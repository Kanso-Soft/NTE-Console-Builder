mod i18n;
mod window_geom;

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use rayon::prelude::*;
use serde::Serialize;
use tauri::{command, Manager};

static NEXT_GEN_ID: AtomicU64 = AtomicU64::new(0);
static CANCEL_UP_TO_ID: AtomicU64 = AtomicU64::new(0);

#[inline(always)]
fn is_gen_cancelled(gen_id: Option<u64>) -> bool {
    match gen_id {
        Some(id) => id <= CANCEL_UP_TO_ID.load(Ordering::Relaxed),
        None => false,
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum StopReason {
    None,
    TimedOut,
    Cancelled,
}

#[derive(Clone, Copy, Default)]
struct SearchStatus {
    hit_limit: bool,
    timed_out: bool,
    cancelled: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct GenerationResult {
    layouts: Vec<Vec<Vec<Vec<i32>>>>,
    hit_limit: bool,
    timed_out: bool,
    cancelled: bool,
}

struct Shape {
    id: usize,
    #[allow(dead_code)]
    name: &'static str,
    type_val: u32,
    cells: &'static [(usize, usize)],
}

const SHAPES: &[Shape] = &[
    // Type II (2 cells)
    Shape { id: 0, name: "Type 2-1", type_val: 2, cells: &[(0, 0), (0, 1)] },
    Shape { id: 1, name: "Type 2-2", type_val: 2, cells: &[(0, 0), (1, 0)] },
    // Type III (3 cells)
    Shape { id: 2, name: "Type 3-1", type_val: 3, cells: &[(0, 0), (0, 1), (0, 2)] },
    Shape { id: 3, name: "Type 3-2", type_val: 3, cells: &[(0, 0), (1, 0), (2, 0)] },
    Shape { id: 4, name: "Type 3-3", type_val: 3, cells: &[(0, 0), (1, 0), (0, 1)] },
    Shape { id: 5, name: "Type 3-4", type_val: 3, cells: &[(1, 0), (0, 1), (1, 1)] },
    Shape { id: 6, name: "Type 3-5", type_val: 3, cells: &[(0, 0), (0, 1), (1, 1)] },
    Shape { id: 7, name: "Type 3-6", type_val: 3, cells: &[(0, 0), (1, 0), (1, 1)] },
    // Type IV (4 cells)
    Shape { id: 8, name: "Type 4-1", type_val: 4, cells: &[(0, 0), (1, 0), (2, 0), (3, 0)] },
    Shape { id: 9, name: "Type 4-2", type_val: 4, cells: &[(0, 0), (0, 1), (0, 2), (0, 3)] },
    Shape { id: 10, name: "Type 4-3", type_val: 4, cells: &[(1, 0), (1, 1), (0, 1), (0, 2)] },
    Shape { id: 11, name: "Type 4-4", type_val: 4, cells: &[(0, 1), (1, 1), (1, 0), (2, 0)] },
];

/// Max (dx, dy) extent per shape id, indexed by shape id. Computed once per
/// process since it only depends on the fixed SHAPES table.
fn shape_bounds() -> &'static [(usize, usize); 12] {
    static BOUNDS: OnceLock<[(usize, usize); 12]> = OnceLock::new();
    BOUNDS.get_or_init(|| {
        let mut bounds = [(0usize, 0usize); 12];
        for shape in SHAPES {
            let max_x = shape.cells.iter().map(|&(dx, _)| dx).max().unwrap_or(0);
            let max_y = shape.cells.iter().map(|&(_, dy)| dy).max().unwrap_or(0);
            bounds[shape.id] = (max_x, max_y);
        }
        bounds
    })
}

/// For each shape id, every anchor position (encoded as `by * cols + bx`,
/// same convention `solve()` uses) where that shape's cells all land on
/// active board cells — independent of occupancy, which changes during the
/// search and can't be precomputed.
///
/// `board_mask`/`cols`/`rows` are fixed for an entire `generate_layouts`
/// request (every combo tried shares the same board), so this used to be
/// redundant work: `solve()` re-checked every position against `board_mask`
/// on every attempt, for every combo — for boards with masked-out ("hole")
/// cells, most of those `0..total` positions can never be valid for a given
/// shape, and re-deriving that from scratch on every single placement
/// attempt, thousands of times, was pure waste. Compute it once per request
/// instead and have `solve()` only ever iterate positions already known to
/// be geometrically valid, leaving occupancy as the only per-attempt check.
type ValidAnchors = [Vec<usize>; 12];

fn compute_valid_anchors(cols: usize, rows: usize, board_mask: &[Vec<bool>]) -> ValidAnchors {
    let bounds = shape_bounds();
    let total = cols * rows;
    std::array::from_fn(|shape_id| {
        let (max_x, max_y) = bounds[shape_id];
        let mut anchors = Vec::new();
        for p in 0..total {
            let bx = p % cols;
            let by = p / cols;
            if bx + max_x >= cols || by + max_y >= rows {
                continue;
            }
            let fits = SHAPES[shape_id].cells.iter().all(|&(dx, dy)| board_mask[by + dy][bx + dx]);
            if fits {
                anchors.push(p);
            }
        }
        anchors
    })
}

#[derive(Clone, Copy, PartialEq, Eq)]
#[repr(align(32))]
struct BB([u64; 4]);

impl BB {
    #[inline(always)]
    const fn zero() -> Self {
        BB([0; 4])
    }

    #[inline(always)]
    fn set(&mut self, bit: usize) {
        self.0[bit >> 6] |= 1u64 << (bit & 63);
    }

    #[inline(always)]
    fn or_with(&self, other: &BB) -> BB {
        BB([
            self.0[0] | other.0[0],
            self.0[1] | other.0[1],
            self.0[2] | other.0[2],
            self.0[3] | other.0[3],
        ])
    }

    #[inline(always)]
    fn intersects(&self, other: &BB) -> bool {
        ((self.0[0] & other.0[0])
            | (self.0[1] & other.0[1])
            | (self.0[2] & other.0[2])
            | (self.0[3] & other.0[3]))
            != 0
    }

    #[inline(always)]
    fn lowest_zero_bit(&self) -> Option<usize> {
        if self.0[0] != u64::MAX {
            return Some(self.0[0].trailing_ones() as usize);
        }
        if self.0[1] != u64::MAX {
            return Some(64 + self.0[1].trailing_ones() as usize);
        }
        if self.0[2] != u64::MAX {
            return Some(128 + self.0[2].trailing_ones() as usize);
        }
        if self.0[3] != u64::MAX {
            return Some(192 + self.0[3].trailing_ones() as usize);
        }
        None
    }
}

#[repr(C)]
#[derive(Clone, Copy)]
struct Placement {
    shape_id: u8,
    mask: BB,
}

struct Placements {
    offsets: [u16; 226],
    all: Vec<Placement>,
}

impl Placements {
    #[inline(always)]
    fn for_cell(&self, cell: usize) -> &[Placement] {
        let start = self.offsets[cell] as usize;
        let end = self.offsets[cell + 1] as usize;
        &self.all[start..end]
    }
}

fn compute_placements(cols: usize, rows: usize, valid_anchors: &ValidAnchors) -> Placements {
    let total = cols * rows;
    let mut by_cell: Vec<Vec<Placement>> = vec![Vec::new(); total];
    for (shape_id, anchors) in valid_anchors.iter().enumerate() {
        for &p in anchors {
            let bx = p % cols;
            let by = p / cols;
            let mut mask = BB::zero();
            for &(dx, dy) in SHAPES[shape_id].cells {
                mask.set((by + dy) * cols + (bx + dx));
            }
            let item = Placement {
                shape_id: shape_id as u8,
                mask,
            };
            for &(dx, dy) in SHAPES[shape_id].cells {
                by_cell[(by + dy) * cols + (bx + dx)].push(item);
            }
        }
    }
    let mut offsets = [0u16; 226];
    let mut all = Vec::new();
    for (c, list) in by_cell.into_iter().enumerate() {
        offsets[c] = all.len() as u16;
        all.extend(list);
    }
    for c in total..226 {
        offsets[c] = all.len() as u16;
    }
    Placements { offsets, all }
}

fn compute_initial_occ(cols: usize, rows: usize, board_mask: &[Vec<bool>]) -> (BB, usize) {
    let total = cols * rows;
    let mut occ = BB::zero();
    for bit in total..256 {
        occ.set(bit);
    }
    let mut active_cells = 0;
    for (r, row) in board_mask.iter().enumerate() {
        for (c, &active) in row.iter().enumerate() {
            if active {
                active_cells += 1;
            } else {
                occ.set(r * cols + c);
            }
        }
    }
    (occ, active_cells)
}

fn materialize(stack: &[(u8, BB)], cols: usize, rows: usize) -> Vec<Vec<Option<(i32, i32)>>> {
    let mut grid = vec![vec![None; cols]; rows];
    for (instance_id, &(shape_id, mask)) in stack.iter().enumerate() {
        for (w, &word) in mask.0.iter().enumerate() {
            let mut word = word;
            while word != 0 {
                let cell = w * 64 + word.trailing_zeros() as usize;
                grid[cell / cols][cell % cols] = Some((shape_id as i32, instance_id as i32));
                word &= word - 1;
            }
        }
    }
    grid
}

type ShapeCounts = [u8; 12];

const MAX_COMBO_ITERS: usize = 5000;

#[allow(clippy::too_many_arguments)]
fn solve_first(
    occ: BB,
    remaining: &mut ShapeCounts,
    pieces_left: usize,
    skips_left: usize,
    stack: &mut [(u8, BB); 128],
    stack_len: usize,
    cols: usize,
    rows: usize,
    placements: &Placements,
    deadline: Option<Instant>,
    gen_id: Option<u64>,
    iters: &mut usize,
) -> (Option<Vec<Vec<Option<(i32, i32)>>>>, StopReason) {
    *iters += 1;
    if *iters > MAX_COMBO_ITERS {
        return (None, StopReason::None);
    }
    if *iters & 511 == 0 {
        if is_gen_cancelled(gen_id) {
            return (None, StopReason::Cancelled);
        }
        if let Some(dl) = deadline {
            if Instant::now() > dl {
                return (None, StopReason::TimedOut);
            }
        }
    }

    if pieces_left == 0 {
        return (Some(materialize(&stack[..stack_len], cols, rows)), StopReason::None);
    }

    let Some(cell) = occ.lowest_zero_bit() else {
        return (None, StopReason::None);
    };

    let cell_placements = placements.for_cell(cell);
    for p in cell_placements {
        let shape_id = p.shape_id as usize;
        if remaining[shape_id] == 0 || occ.intersects(&p.mask) {
            continue;
        }
        remaining[shape_id] -= 1;
        stack[stack_len] = (p.shape_id, p.mask);
        let (found, stop) = solve_first(
            occ.or_with(&p.mask),
            remaining,
            pieces_left - 1,
            skips_left,
            stack,
            stack_len + 1,
            cols,
            rows,
            placements,
            deadline,
            gen_id,
            iters,
        );
        remaining[shape_id] += 1;
        if stop != StopReason::None {
            return (None, stop);
        }
        if found.is_some() {
            return (found, StopReason::None);
        }
    }

    if skips_left > 0 {
        let mut skipped = occ;
        skipped.set(cell);
        let (found, stop) = solve_first(
            skipped,
            remaining,
            pieces_left,
            skips_left - 1,
            stack,
            stack_len,
            cols,
            rows,
            placements,
            deadline,
            gen_id,
            iters,
        );
        if stop != StopReason::None {
            return (None, stop);
        }
        if found.is_some() {
            return (found, StopReason::None);
        }
    }

    (None, StopReason::None)
}

#[allow(clippy::too_many_arguments)]
fn run_solver_first(
    counts: &ShapeCounts,
    cols: usize,
    rows: usize,
    initial_occ: BB,
    active_cells: usize,
    placements: &Placements,
    deadline: Option<Instant>,
    gen_id: Option<u64>,
) -> (Option<Vec<Vec<Option<(i32, i32)>>>>, StopReason) {
    let mut total_pieces = 0usize;
    let mut piece_cells = 0usize;
    for sid in 0..12 {
        let c = counts[sid] as usize;
        total_pieces += c;
        piece_cells += c * SHAPES[sid].cells.len();
    }
    if piece_cells > active_cells {
        return (None, StopReason::None);
    }
    let skips_left = active_cells - piece_cells;
    let mut stack = [(0u8, BB::zero()); 128];
    let mut remaining = *counts;
    let mut iters = 0usize;
    solve_first(
        initial_occ,
        &mut remaining,
        total_pieces,
        skips_left,
        &mut stack,
        0,
        cols,
        rows,
        placements,
        deadline,
        gen_id,
        &mut iters,
    )
}

fn compute_max_packable(cols: usize, rows: usize, board_mask: &[Vec<bool>]) -> [u8; 12] {
    let total_active_cells = board_mask.iter().flat_map(|r| r.iter()).filter(|&&b| b).count();
    let mut max_pack = [0u8; 12];

    for sid in 0..12 {
        let shape = &SHAPES[sid];
        let sz = shape.cells.len();
        let cell_upper_bound = (total_active_cells / sz) as u8;

        let geom_bound = match sid {
            // Horizontal bars: 1x2, 1x3, 1x4 (shapes 0, 2, 8)
            0 | 2 | 8 => {
                let w = match sid {
                    0 => 2,
                    2 => 3,
                    8 => 4,
                    _ => unreachable!(),
                };
                let mut sum = 0usize;
                for r in 0..rows {
                    let mut seg = 0usize;
                    for c in 0..cols {
                        if board_mask[r][c] {
                            seg += 1;
                        } else {
                            sum += seg / w;
                            seg = 0;
                        }
                    }
                    sum += seg / w;
                }
                sum as u8
            }
            // Vertical bars: 2x1, 3x1, 4x1 (shapes 1, 3, 9)
            1 | 3 | 9 => {
                let h = match sid {
                    1 => 2,
                    3 => 3,
                    9 => 4,
                    _ => unreachable!(),
                };
                let mut sum = 0usize;
                for c in 0..cols {
                    let mut seg = 0usize;
                    for r in 0..rows {
                        if board_mask[r][c] {
                            seg += 1;
                        } else {
                            sum += seg / h;
                            seg = 0;
                        }
                    }
                    sum += seg / h;
                }
                sum as u8
            }
            _ => cell_upper_bound,
        };

        max_pack[sid] = geom_bound.min(cell_upper_bound);
    }

    max_pack
}

#[allow(dead_code)]
fn run_solver_multi(
    counts: &ShapeCounts,
    cols: usize,
    rows: usize,
    initial_occ: BB,
    active_cells: usize,
    placements: &Placements,
    limit: usize,
    deadline: Option<Instant>,
) -> Vec<Vec<Vec<Option<(i32, i32)>>>> {
    let mut total_pieces = 0usize;
    let mut piece_cells = 0usize;
    for sid in 0..12 {
        let c = counts[sid] as usize;
        total_pieces += c;
        piece_cells += c * SHAPES[sid].cells.len();
    }
    if piece_cells > active_cells {
        return Vec::new();
    }
    let skips_left = active_cells - piece_cells;
    let mut results = Vec::new();
    let mut iters = 0usize;
    let mut stack = [(0u8, BB::zero()); 128];
    let mut remaining = *counts;

    #[allow(clippy::too_many_arguments)]
    fn solve(
        occ: BB,
        remaining: &mut ShapeCounts,
        pieces_left: usize,
        skips_left: usize,
        stack: &mut [(u8, BB); 128],
        stack_len: usize,
        cols: usize,
        rows: usize,
        placements: &Placements,
        limit: usize,
        deadline: Option<Instant>,
        iters: &mut usize,
        results: &mut Vec<Vec<Vec<Option<(i32, i32)>>>>,
    ) -> bool {
        *iters += 1;
        if let Some(dl) = deadline {
            if *iters & 2047 == 0 && Instant::now() > dl {
                return true;
            }
        }
        if results.len() >= limit {
            return false;
        }
        if pieces_left == 0 {
            results.push(materialize(&stack[..stack_len], cols, rows));
            return false;
        }
        let Some(cell) = occ.lowest_zero_bit() else {
            return false;
        };

        for p in placements.for_cell(cell) {
            if results.len() >= limit {
                break;
            }
            let shape_id = p.shape_id as usize;
            if remaining[shape_id] == 0 || occ.intersects(&p.mask) {
                continue;
            }
            remaining[shape_id] -= 1;
            stack[stack_len] = (p.shape_id, p.mask);
            let timed_out = solve(
                occ.or_with(&p.mask),
                remaining,
                pieces_left - 1,
                skips_left,
                stack,
                stack_len + 1,
                cols,
                rows,
                placements,
                limit,
                deadline,
                iters,
                results,
            );
            remaining[shape_id] += 1;
            if timed_out {
                return true;
            }
        }

        if results.len() < limit && skips_left > 0 {
            let mut skipped = occ;
            skipped.set(cell);
            let timed_out = solve(
                skipped,
                remaining,
                pieces_left,
                skips_left - 1,
                stack,
                stack_len,
                cols,
                rows,
                placements,
                limit,
                deadline,
                iters,
                results,
            );
            if timed_out {
                return true;
            }
        }
        false
    }

    solve(
        initial_occ,
        &mut remaining,
        total_pieces,
        skips_left,
        &mut stack,
        0,
        cols,
        rows,
        placements,
        limit,
        deadline,
        &mut iters,
        &mut results,
    );

    results
}

#[allow(dead_code)]
fn run_solver(
    shapes_to_place: &[usize],
    cols: usize,
    board_mask: &[Vec<bool>],
    placements: &Placements,
    limit: usize,
    deadline: Option<Instant>,
) -> Vec<Vec<Vec<Option<(i32, i32)>>>> {
    let rows = board_mask.len();
    let (initial_occ, active_cells) = compute_initial_occ(cols, rows, board_mask);
    let mut counts = [0u8; 12];
    for &sid in shapes_to_place {
        if sid < 12 {
            counts[sid] += 1;
        }
    }
    run_solver_multi(
        &counts,
        cols,
        rows,
        initial_occ,
        active_cells,
        placements,
        limit,
        deadline,
    )
}

fn combinations_with_replacement_counts(
    items: &[usize],
    max_packable: &[u8; 12],
    k: usize,
) -> Vec<ShapeCounts> {
    if k == 0 {
        return vec![[0u8; 12]];
    }
    if items.is_empty() {
        return vec![];
    }
    let mut res = Vec::new();
    let mut current = [0u8; 12];
    fn backtrack(
        start: usize,
        items: &[usize],
        max_packable: &[u8; 12],
        k: usize,
        depth: usize,
        current: &mut ShapeCounts,
        res: &mut Vec<ShapeCounts>,
    ) {
        if depth == k {
            res.push(*current);
            return;
        }
        for i in start..items.len() {
            let sid = items[i];
            if current[sid] < max_packable[sid] {
                current[sid] += 1;
                backtrack(i, items, max_packable, k, depth + 1, current, res);
                current[sid] -= 1;
            }
        }
    }
    backtrack(0, items, max_packable, k, 0, &mut current, &mut res);
    res
}

fn generate_filler_combos_counts<F>(
    shape_ids: &[usize],
    max_packable: &[u8; 12],
    mand_counts: &ShapeCounts,
    target_cells: usize,
    mut callback: F,
) where
    F: FnMut(&ShapeCounts) -> bool,
{
    if target_cells == 0 {
        let counts = [0u8; 12];
        callback(&counts);
        return;
    }
    if shape_ids.is_empty() {
        return;
    }
    let mut current_counts = [0u8; 12];
    fn backtrack<F>(
        start_idx: usize,
        shape_ids: &[usize],
        max_packable: &[u8; 12],
        mand_counts: &ShapeCounts,
        target_cells: usize,
        current_sum: usize,
        counts: &mut ShapeCounts,
        callback: &mut F,
    ) -> bool
    where
        F: FnMut(&ShapeCounts) -> bool,
    {
        if current_sum == target_cells {
            return callback(counts);
        }
        for i in start_idx..shape_ids.len() {
            let sid = shape_ids[i];
            let size = SHAPES[sid].cells.len();
            if counts[sid] + mand_counts[sid] < max_packable[sid] && current_sum + size <= target_cells {
                counts[sid] += 1;
                let continue_search = backtrack(
                    i,
                    shape_ids,
                    max_packable,
                    mand_counts,
                    target_cells,
                    current_sum + size,
                    counts,
                    callback,
                );
                counts[sid] -= 1;
                if !continue_search {
                    return false;
                }
            }
        }
        true
    }
    backtrack(0, shape_ids, max_packable, mand_counts, target_cells, 0, &mut current_counts, &mut callback);
}

#[allow(clippy::too_many_arguments)]
fn _generate_with_quotas(
    specific_counts: &HashMap<String, u32>,
    type_quotas: &HashMap<String, String>,
    excluded_shapes: &[bool; 12],
    cols: usize,
    board_mask: &[Vec<bool>],
    placements: &Placements,
    limit: usize,
    deadline: Option<Instant>,
    gen_id: Option<u64>,
    use_multithreading: bool,
) -> (Vec<Vec<Vec<Option<(i32, i32)>>>>, SearchStatus) {
    let mut status = SearchStatus::default();
    let rows = board_mask.len();
    let (initial_occ, total_active_cells) = compute_initial_occ(cols, rows, board_mask);
    let max_packable = compute_max_packable(cols, rows, board_mask);

    let mut specific_counts_arr = [0u8; 12];
    for (sid_str, &count) in specific_counts.iter() {
        if let Ok(sid) = sid_str.parse::<usize>() {
            if sid < 12 {
                if count > 0 && (excluded_shapes[sid] || (count as u8) > max_packable[sid]) {
                    return (Vec::new(), status);
                }
                specific_counts_arr[sid] += count as u8;
            }
        }
    }

    let mut shapes_by_type: [Vec<usize>; 5] = [Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new()];
    for s in SHAPES {
        if !excluded_shapes[s.id] {
            shapes_by_type[s.type_val as usize].push(s.id);
        }
    }

    let mut mandatory_combos: Vec<ShapeCounts> = vec![specific_counts_arr];

    for t_val in [2, 3, 4] {
        let t_val_str = t_val.to_string();
        let quota = type_quotas
            .get(&t_val_str)
            .and_then(|s| s.parse::<usize>().ok())
            .unwrap_or(0);

        let mut spec_sum = 0;
        for sid in 0..12 {
            if SHAPES[sid].type_val == t_val {
                spec_sum += specific_counts_arr[sid] as usize;
            }
        }

        if quota > 0 {
            let target_count = std::cmp::max(quota, spec_sum);
            let extra_count = target_count.saturating_sub(spec_sum);
            if extra_count > 0 {
                let available_ids = &shapes_by_type[t_val as usize];
                let combos = combinations_with_replacement_counts(available_ids, &max_packable, extra_count);
                let mut new_combos = Vec::with_capacity(mandatory_combos.len() * combos.len());
                for existing in &mandatory_combos {
                    for c in &combos {
                        let mut next = *existing;
                        let mut valid = true;
                        for sid in 0..12 {
                            next[sid] += c[sid];
                            if next[sid] > max_packable[sid] {
                                valid = false;
                                break;
                            }
                        }
                        if valid {
                            new_combos.push(next);
                        }
                    }
                }
                mandatory_combos = new_combos;
            }
        }
    }

    let mut unblocked_shape_ids = Vec::new();
    for t_val in [2, 3, 4] {
        let t_val_str = t_val.to_string();
        let q = type_quotas
            .get(&t_val_str)
            .and_then(|s| s.parse::<usize>().ok())
            .unwrap_or(0);
        if q == 0 {
            unblocked_shape_ids.extend(&shapes_by_type[t_val as usize]);
        }
    }

    let mut all_results = Vec::with_capacity(limit.min(5000));
    let found_count = AtomicUsize::new(0);
    let saw_timeout = std::sync::atomic::AtomicBool::new(false);
    let saw_cancel = std::sync::atomic::AtomicBool::new(false);

    for mand_counts in &mandatory_combos {
        if is_gen_cancelled(gen_id) {
            status.cancelled = true;
            break;
        }
        if let Some(dl) = deadline {
            if Instant::now() > dl {
                status.timed_out = true;
                break;
            }
        }

        let mut mand_cells = 0usize;
        for sid in 0..12 {
            mand_cells += (mand_counts[sid] as usize) * SHAPES[sid].cells.len();
        }

        if total_active_cells < mand_cells {
            continue;
        }
        let rem_cells = total_active_cells - mand_cells;

        let mut chunk: Vec<ShapeCounts> = Vec::with_capacity(4096);

        let mut process_chunk = |chunk_vec: &mut Vec<ShapeCounts>| -> bool {
            if chunk_vec.is_empty() {
                return false;
            }
            if use_multithreading {
                let found: Vec<Vec<Vec<Option<(i32, i32)>>>> = chunk_vec
                    .par_iter()
                    .filter_map(|filler_counts| {
                        if found_count.load(Ordering::Relaxed) >= limit {
                            return None;
                        }
                        if is_gen_cancelled(gen_id) {
                            saw_cancel.store(true, Ordering::Relaxed);
                            return None;
                        }
                        if let Some(dl) = deadline {
                            if Instant::now() > dl {
                                saw_timeout.store(true, Ordering::Relaxed);
                                return None;
                            }
                        }
                        let mut full_counts = [0u8; 12];
                        for sid in 0..12 {
                            full_counts[sid] = mand_counts[sid] + filler_counts[sid];
                        }

                        let (layout, stop) = run_solver_first(
                            &full_counts,
                            cols,
                            rows,
                            initial_occ,
                            total_active_cells,
                            placements,
                            deadline,
                            gen_id,
                        );
                        match stop {
                            StopReason::Cancelled => saw_cancel.store(true, Ordering::Relaxed),
                            StopReason::TimedOut => saw_timeout.store(true, Ordering::Relaxed),
                            StopReason::None => {}
                        }
                        if layout.is_some() {
                            found_count.fetch_add(1, Ordering::Relaxed);
                        }
                        layout
                    })
                    .collect();

                for layout in found {
                    if all_results.len() < limit {
                        all_results.push(layout);
                    } else {
                        status.hit_limit = true;
                        break;
                    }
                }
            } else {
                for filler_counts in chunk_vec.iter() {
                    if all_results.len() >= limit {
                        status.hit_limit = true;
                        break;
                    }
                    if is_gen_cancelled(gen_id) {
                        status.cancelled = true;
                        break;
                    }
                    if let Some(dl) = deadline {
                        if Instant::now() > dl {
                            status.timed_out = true;
                            break;
                        }
                    }
                    let mut full_counts = [0u8; 12];
                    for sid in 0..12 {
                        full_counts[sid] = mand_counts[sid] + filler_counts[sid];
                    }

                    let (layout, stop) = run_solver_first(
                        &full_counts,
                        cols,
                        rows,
                        initial_occ,
                        total_active_cells,
                        placements,
                        deadline,
                        gen_id,
                    );
                    match stop {
                        StopReason::Cancelled => {
                            status.cancelled = true;
                            break;
                        }
                        StopReason::TimedOut => {
                            status.timed_out = true;
                            break;
                        }
                        StopReason::None => {}
                    }
                    if let Some(l) = layout {
                        all_results.push(l);
                    }
                }
            }
            chunk_vec.clear();
            if all_results.len() >= limit {
                status.hit_limit = true;
            }
            if saw_cancel.load(Ordering::Relaxed) {
                status.cancelled = true;
            }
            if saw_timeout.load(Ordering::Relaxed) {
                status.timed_out = true;
            }
            status.hit_limit || status.cancelled || status.timed_out
        };

        generate_filler_combos_counts(&unblocked_shape_ids, &max_packable, mand_counts, rem_cells, |filler_counts| {
            if is_gen_cancelled(gen_id) {
                saw_cancel.store(true, Ordering::Relaxed);
                return false;
            }
            if let Some(dl) = deadline {
                if Instant::now() > dl {
                    saw_timeout.store(true, Ordering::Relaxed);
                    return false;
                }
            }

            chunk.push(*filler_counts);
            if chunk.len() >= 4096 {
                if process_chunk(&mut chunk) {
                    return false;
                }
            }
            true
        });
        let should_break = process_chunk(&mut chunk);
        if saw_cancel.load(Ordering::Relaxed) {
            status.cancelled = true;
        }
        if saw_timeout.load(Ordering::Relaxed) {
            status.timed_out = true;
        }
        if should_break || status.cancelled || status.timed_out {
            break;
        }
    }

    (all_results, status)
}

#[allow(clippy::too_many_arguments)]
fn generate_layouts_combined(
    specific_counts: &HashMap<String, u32>,
    type_quotas: &HashMap<String, String>,
    excluded_shapes: &[bool; 12],
    cols: usize,
    rows: usize,
    board_mask: &[Vec<bool>],
    timeout_sec: f64,
    gen_id: Option<u64>,
    use_multithreading: bool
) -> (Vec<Vec<Vec<Option<(i32, i32)>>>>, SearchStatus) {
    let total_active_cells = board_mask.iter().flat_map(|r| r.iter()).filter(|&&b| b).count();
    let valid_anchors = compute_valid_anchors(cols, rows, board_mask);
    let placements = compute_placements(cols, rows, &valid_anchors);
    let overall_deadline = Instant::now() + Duration::from_secs_f64(timeout_sec);

    let mut max_types = Vec::new();
    for (t, val) in type_quotas.iter() {
        if val == "Max" {
            if let Ok(t_val) = t.parse::<u32>() {
                max_types.push(t_val);
            }
        }
    }
    max_types.sort_by(|a, b| b.cmp(a));

    if !max_types.is_empty() {
        let mut resolved_quotas: HashMap<u32, usize> = HashMap::new();
        for (t_str, val) in type_quotas.iter() {
            if let Ok(t_val) = t_str.parse::<u32>() {
                let q = if val == "Max" { 0 } else { val.parse::<usize>().unwrap_or(0) };
                resolved_quotas.insert(t_val, q);
            }
        }

        for &t_max in &max_types {
            if is_gen_cancelled(gen_id) {
                return (Vec::new(), SearchStatus { hit_limit: false, timed_out: false, cancelled: true });
            }

            let mut mand_cells = 0;
            for (sid_str, &count) in specific_counts.iter() {
                if let Ok(sid) = sid_str.parse::<usize>() {
                    mand_cells += (count as usize) * SHAPES[sid].cells.len();
                }
            }

            for (&t_val, &q) in resolved_quotas.iter() {
                if q > 0 {
                    let mut spec_sum = 0;
                    for (sid_str, &count) in specific_counts.iter() {
                        if let Ok(sid) = sid_str.parse::<usize>() {
                            if SHAPES[sid].type_val == t_val {
                                spec_sum += count as usize;
                            }
                        }
                    }
                    mand_cells += q.saturating_sub(spec_sum) * (t_val as usize);
                }
            }

            let mut spec_sum_max = 0;
            for (sid_str, &count) in specific_counts.iter() {
                if let Ok(sid) = sid_str.parse::<usize>() {
                    if SHAPES[sid].type_val == t_max {
                        spec_sum_max += count as usize;
                    }
                }
            }

            let any_unexcluded = SHAPES.iter().any(|s| s.type_val == t_max && !excluded_shapes[s.id]);
            let rem_cells = total_active_cells.saturating_sub(mand_cells);
            let max_possible_count = if any_unexcluded {
                spec_sum_max + rem_cells / (t_max as usize)
            } else {
                spec_sum_max
            };
            let mut best_q = spec_sum_max as i32;

            for test_q in (spec_sum_max..=max_possible_count).rev() {
                if is_gen_cancelled(gen_id) {
                    return (Vec::new(), SearchStatus { hit_limit: false, timed_out: false, cancelled: true });
                }
                if Instant::now() > overall_deadline {
                    break;
                }
                let mut current_quotas = HashMap::new();
                for (&k, &v) in resolved_quotas.iter() {
                    current_quotas.insert(k.to_string(), v.to_string());
                }
                current_quotas.insert(t_max.to_string(), test_q.to_string());

                let (layouts, _) = _generate_with_quotas(
                    specific_counts,
                    &current_quotas,
                    excluded_shapes,
                    cols,
                    board_mask,
                    &placements,
                    1,
                    Some(overall_deadline),
                    gen_id,
                    use_multithreading,
                );
                if !layouts.is_empty() {
                    best_q = test_q as i32;
                    break;
                }
            }

            resolved_quotas.insert(t_max, best_q.max(0) as usize);
        }

        let mut final_quotas = HashMap::new();
        for (&k, &v) in resolved_quotas.iter() {
            final_quotas.insert(k.to_string(), v.to_string());
        }

        let final_deadline = std::cmp::max(overall_deadline, Instant::now() + Duration::from_millis(300));
        _generate_with_quotas(
            specific_counts,
            &final_quotas,
            excluded_shapes,
            cols,
            board_mask,
            &placements,
            5000,
            Some(final_deadline),
            gen_id,
            use_multithreading,
        )
    } else {
        _generate_with_quotas(
            specific_counts,
            type_quotas,
            excluded_shapes,
            cols,
            board_mask,
            &placements,
            5000,
            Some(overall_deadline),
            gen_id,
            use_multithreading,
        )
    }
}

#[command]
fn cancel_generation() {
    let latest = NEXT_GEN_ID.load(Ordering::SeqCst);
    CANCEL_UP_TO_ID.fetch_max(latest, Ordering::SeqCst);
}

#[command]
async fn generate_layouts(
    specific_counts: HashMap<String, u32>,
    type_quotas: HashMap<String, String>,
    excluded_shapes: Option<Vec<usize>>,
    cols: usize,
    rows: usize,
    board_mask: Vec<Vec<bool>>,
    timeout_sec: f64,
    use_multithreading: bool
) -> Result<GenerationResult, String> {
    if !(1..=15).contains(&cols) || !(1..=15).contains(&rows) {
        return Err(match i18n::current_lang() {
            i18n::AppLang::En => format!("Board size must be between 1 and 15 in each dimension (got {}x{}).", cols, rows),
            i18n::AppLang::Uk => format!("Розмір поля має бути від 1 до 15 по кожному виміру (отримано {}x{}).", cols, rows),
            i18n::AppLang::Ru => format!("Размер поля должен быть от 1 до 15 по каждому измерению (получено {}x{}).", cols, rows),
        });
    }
    if board_mask.len() != rows || board_mask.iter().any(|row| row.len() != cols) {
        return Err(i18n::tr(
            "board_mask dimensions do not match cols/rows.",
            "Розміри board_mask не збігаються з cols/rows.",
            "Размеры board_mask не совпадают с cols/rows.",
        ).to_string());
    }
    if !timeout_sec.is_finite() || timeout_sec <= 0.0 || timeout_sec > 600.0 {
        return Err(i18n::tr(
            "timeout_sec must be between 0 and 600 seconds.",
            "timeout_sec має бути в межах від 0 до 600 секунд.",
            "timeout_sec должен быть в пределах от 0 до 600 секунд.",
        ).to_string());
    }
    let mut excluded_mask = [false; 12];
    if let Some(ref excluded_list) = excluded_shapes {
        for &id in excluded_list {
            if id >= SHAPES.len() {
                return Err(match i18n::current_lang() {
                    i18n::AppLang::En => format!("Unknown excluded shape id {}.", id),
                    i18n::AppLang::Uk => format!("Невідомий id виключеної фігури {}.", id),
                    i18n::AppLang::Ru => format!("Неизвестный id исключённой фигуры {}.", id),
                });
            }
            excluded_mask[id] = true;
        }
    }
    let max_cells = cols * rows;
    for (id_str, &count) in specific_counts.iter() {
        let id: usize = id_str.parse().map_err(|_| match i18n::current_lang() {
            i18n::AppLang::En => format!("Invalid shape id '{}'.", id_str),
            i18n::AppLang::Uk => format!("Некоректний id фігури '{}'.", id_str),
            i18n::AppLang::Ru => format!("Некорректный id фигуры '{}'.", id_str),
        })?;
        if id >= SHAPES.len() {
            return Err(match i18n::current_lang() {
                i18n::AppLang::En => format!("Unknown shape id {}.", id),
                i18n::AppLang::Uk => format!("Невідомий id фігури {}.", id),
                i18n::AppLang::Ru => format!("Неизвестный id фигуры {}.", id),
            });
        }
        if count as usize > max_cells {
            return Err(match i18n::current_lang() {
                i18n::AppLang::En => format!("Count for shape {} is too large.", id),
                i18n::AppLang::Uk => format!("Занадто велика кількість для фігури {}.", id),
                i18n::AppLang::Ru => format!("Слишком большое количество для фигуры {}.", id),
            });
        }
    }
    for (type_str, quota_str) in type_quotas.iter() {
        let type_val: u32 = type_str.parse().map_err(|_| match i18n::current_lang() {
            i18n::AppLang::En => format!("Invalid module type '{}'.", type_str),
            i18n::AppLang::Uk => format!("Некоректний тип модуля '{}'.", type_str),
            i18n::AppLang::Ru => format!("Некорректный тип модуля '{}'.", type_str),
        })?;
        if ![2, 3, 4].contains(&type_val) {
            return Err(match i18n::current_lang() {
                i18n::AppLang::En => format!("Unknown module type {}.", type_val),
                i18n::AppLang::Uk => format!("Невідомий тип модуля {}.", type_val),
                i18n::AppLang::Ru => format!("Неизвестный тип модуля {}.", type_val),
            });
        }
        if quota_str != "Max" {
            let q: usize = quota_str.parse().map_err(|_| match i18n::current_lang() {
                i18n::AppLang::En => format!("Invalid quota '{}' for type {}.", quota_str, type_val),
                i18n::AppLang::Uk => format!("Некоректна квота '{}' для типу {}.", quota_str, type_val),
                i18n::AppLang::Ru => format!("Некорректная квота '{}' для типа {}.", quota_str, type_val),
            })?;
            if q > max_cells {
                return Err(match i18n::current_lang() {
                    i18n::AppLang::En => format!("Quota for type {} is too large.", type_val),
                    i18n::AppLang::Uk => format!("Занадто велика квота для типу {}.", type_val),
                    i18n::AppLang::Ru => format!("Слишком большая квота для типа {}.", type_val),
                });
            }
        }
    }

    let gen_id = NEXT_GEN_ID.fetch_add(1, Ordering::SeqCst) + 1;
    log::info!(
        "Starting layout generation #{}: cols={}, rows={}, timeout={}s, multithreading={}",
        gen_id, cols, rows, timeout_sec, use_multithreading
    );

    tauri::async_runtime::spawn_blocking(move || {
        let (layouts, status) = generate_layouts_combined(
            &specific_counts,
            &type_quotas,
            &excluded_mask,
            cols,
            rows,
            &board_mask,
            timeout_sec,
            Some(gen_id),
            use_multithreading
        );

        log::info!(
            "Layout generation #{} finished: {} layouts (hit_limit={}, timed_out={}, cancelled={}).",
            gen_id, layouts.len(), status.hit_limit, status.timed_out, status.cancelled
        );

        let js_layouts = layouts.into_iter().map(|layout| {
            layout.into_iter().map(|row| {
                row.into_iter().map(|cell| {
                    match cell {
                        Some((s, i)) => vec![s, i],
                        None => vec![],
                    }
                }).collect()
            }).collect()
        }).collect();

        GenerationResult {
            layouts: js_layouts,
            hit_limit: status.hit_limit,
            timed_out: status.timed_out,
            cancelled: status.cancelled,
        }
    })
    .await
    .map_err(|e| match i18n::current_lang() {
        i18n::AppLang::En => format!("Layout generation task failed: {e}"),
        i18n::AppLang::Uk => format!("Помилка завдання генерації макетів: {e}"),
        i18n::AppLang::Ru => format!("Ошибка задачи генерации макетов: {e}"),
    })
}

fn legacy_presets_path() -> std::path::PathBuf {
    let mut path = std::env::current_exe().unwrap_or_else(|_| std::path::PathBuf::from("."));
    path.pop();
    path.join("board_presets.json")
}

fn get_presets_path() -> std::path::PathBuf {
    if let Some(dir) = window_geom::app_data_dir() {
        return dir.join("board_presets.json");
    }
    legacy_presets_path()
}

#[command]
fn load_presets() -> Result<String, String> {
    let path = get_presets_path();
    log::info!("Loading presets from {:?}", path);
    match std::fs::read_to_string(&path) {
        Ok(data) => Ok(data),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            // Migrate legacy presets stored alongside the executable if present
            let legacy = legacy_presets_path();
            if legacy != path && legacy.exists() {
                if let Ok(data) = std::fs::read_to_string(&legacy) {
                    let _ = window_geom::atomic_write(&path, &data);
                    return Ok(data);
                }
            }
            Ok("{}".to_string())
        }
        Err(e) => {
            log::error!("Failed to load presets: {}", e);
            Err(e.to_string())
        }
    }
}

#[command]
fn save_presets(data: String) -> Result<(), String> {
    let path = get_presets_path();
    log::info!("Saving presets to {:?}", path);
    window_geom::atomic_write(&path, &data).map_err(|e| {
        log::error!("Failed to save presets: {}", e);
        e.to_string()
    })
}

/// Reads a file the user drag-and-dropped onto the window, for the presets
/// import flow. The frontend only gets a path (not file contents) from
/// Tauri's native drag-drop event, so this is the "did the user actually
/// drop something sane" gate — reject anything that isn't a modestly-sized
/// `.json` file before ever trying to parse it as presets.
#[command]
fn read_dropped_preset_file(path: String) -> Result<String, String> {
    let file_path = std::path::Path::new(&path);
    let has_json_extension = file_path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("json"));
    if !has_json_extension {
        return Err(i18n::tr(
            "Only .json files can be imported.",
            "Можна імпортувати лише файли формату .json.",
            "Можно импортировать только файлы формата .json.",
        ).to_string());
    }

    let metadata = std::fs::metadata(file_path).map_err(|e| e.to_string())?;
    if !metadata.is_file() {
        return Err(i18n::tr(
            "Dropped item is not a file.",
            "Перетягнутий елемент не є файлом.",
            "Перетащенный элемент не является файлом.",
        ).to_string());
    }
    const MAX_IMPORT_BYTES: u64 = 10 * 1024 * 1024; // generous cap for a presets export, rejects an obviously-wrong file
    if metadata.len() > MAX_IMPORT_BYTES {
        return Err(i18n::tr(
            "File is too large to be a valid presets export.",
            "Файл завеликий для коректного експорту пресетів.",
            "Файл слишком большой для корректного экспорта пресетов.",
        ).to_string());
    }

    std::fs::read_to_string(file_path).map_err(|e| e.to_string())
}

#[command]
async fn save_solution_png(bytes: Vec<u8>, default_name: String) -> Result<String, String> {
    let filter_label = i18n::tr("PNG Image", "Зображення PNG", "Изображение PNG").to_string();
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(path) = rfd::FileDialog::new()
            .set_file_name(&default_name)
            .add_filter(&filter_label, &["png"])
            .save_file()
        {
            std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;
            Ok(path.to_string_lossy().to_string())
        } else {
            Ok("".to_string())
        }
    })
    .await
    .map_err(|e| match i18n::current_lang() {
        i18n::AppLang::En => format!("Save PNG dialog failed: {e}"),
        i18n::AppLang::Uk => format!("Помилка діалогу збереження PNG: {e}"),
        i18n::AppLang::Ru => format!("Ошибка диалога сохранения PNG: {e}"),
    })?
}

#[command]
async fn export_presets_dialog(data: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(path) = rfd::FileDialog::new()
            .set_file_name("board_presets.json")
            .add_filter("JSON", &["json"])
            .save_file()
        {
            log::info!("Exporting presets to {:?}", path);
            window_geom::atomic_write(&path, &data).map_err(|e| {
                log::error!("Failed to export presets: {}", e);
                e.to_string()
            })?;
            Ok(path.to_string_lossy().to_string())
        } else {
            Ok("".to_string())
        }
    })
    .await
    .map_err(|e| match i18n::current_lang() {
        i18n::AppLang::En => format!("Export dialog task failed: {e}"),
        i18n::AppLang::Uk => format!("Помилка діалогу експорту: {e}"),
        i18n::AppLang::Ru => format!("Ошибка диалога экспорта: {e}"),
    })?
}

static IS_RESTARTING_UI: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static STARTUP_TIME: OnceLock<Instant> = OnceLock::new();

fn is_in_startup_grace_period() -> bool {
    STARTUP_TIME
        .get()
        .map_or(false, |t| t.elapsed() < Duration::from_secs(4))
}

#[allow(dead_code)]
fn is_dev_server_running(dev_url: &tauri::Url) -> bool {
    let host = dev_url.host_str().unwrap_or("127.0.0.1");
    let port = dev_url.port().unwrap_or(1420);
    let addr = format!("{host}:{port}");
    use std::net::{TcpStream, ToSocketAddrs};
    if let Ok(mut addrs) = addr.to_socket_addrs() {
        if let Some(sock_addr) = addrs.next() {
            return TcpStream::connect_timeout(&sock_addr, Duration::from_millis(50)).is_ok();
        }
    }
    false
}

static MINIMIZE_TO_TRAY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

struct TrayMenuState(
    std::sync::Mutex<Option<(tauri::menu::MenuItem<tauri::Wry>, tauri::menu::MenuItem<tauri::Wry>)>>,
);

#[command]
fn set_app_language(app: tauri::AppHandle, lang: String) -> String {
    let resolved = i18n::set_lang(&lang);
    if let Some(state) = app.try_state::<TrayMenuState>() {
        if let Ok(guard) = state.0.lock() {
            if let Some((ref show_i, ref quit_i)) = *guard {
                let _ = show_i.set_text(i18n::tr("Show", "Показати", "Показать"));
                let _ = quit_i.set_text(i18n::tr("Quit", "Вихід", "Выход"));
            }
        }
    }
    resolved.as_code().to_string()
}

#[command]
fn get_app_language() -> String {
    i18n::current_lang().as_code().to_string()
}

#[command]
fn set_minimize_to_tray(enabled: bool) {
    MINIMIZE_TO_TRAY.store(enabled, Ordering::SeqCst);
}

#[command]
fn get_minimize_to_tray() -> bool {
    MINIMIZE_TO_TRAY.load(Ordering::SeqCst)
}

#[command]
fn close_app(window: tauri::Window) {
    window_geom::save_window(&window);
    window.close().unwrap_or_default();
}

#[command]
fn minimize_app(window: tauri::Window) {
    window.minimize().unwrap_or_default();
}

static SAVED_VIBRANCY_MODE: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(0); // 0=mica, 1=acrylic, 2=none
static SAVED_ACRYLIC_TINT: std::sync::atomic::AtomicU32 =
    std::sync::atomic::AtomicU32::new(u32::from_be_bytes([11, 15, 23, 180]));

fn saved_vibrancy_state() -> (u8, (u8, u8, u8, u8)) {
    let mode = SAVED_VIBRANCY_MODE.load(Ordering::Relaxed);
    let [r, g, b, a] = SAVED_ACRYLIC_TINT.load(Ordering::Relaxed).to_be_bytes();
    (mode, (r, g, b, a))
}

#[cfg(target_os = "windows")]
macro_rules! apply_saved_vibrancy {
    ($win:expr) => {{
        use window_vibrancy::{apply_acrylic, apply_mica, clear_acrylic, clear_mica};
        let _ = clear_acrylic($win);
        let _ = clear_mica($win);
        let (mode, tint) = saved_vibrancy_state();
        match mode {
            1 => apply_acrylic($win, Some(tint)).map_err(|e| e.to_string()),
            2 => Ok(()),
            _ => {
                if let Err(e) = apply_mica($win, Some(true)) {
                    apply_acrylic($win, Some(tint)).map_err(|_| e.to_string())
                } else {
                    Ok(())
                }
            }
        }
    }};
}

#[command]
fn set_window_effect(
    window: tauri::Window,
    effect: String,
    color: Option<(u8, u8, u8, u8)>,
) -> Result<String, String> {
    let mode = match effect.as_str() {
        "acrylic" => 1,
        "none" | "off" => 2,
        _ => 0,
    };
    SAVED_VIBRANCY_MODE.store(mode, Ordering::Relaxed);
    if let Some((r, g, b, a)) = color {
        SAVED_ACRYLIC_TINT.store(u32::from_be_bytes([r, g, b, a]), Ordering::Relaxed);
    }

    #[cfg(target_os = "windows")]
    {
        apply_saved_vibrancy!(&window)?;
    }
    Ok(i18n::tr("Effect applied", "Ефект застосовано", "Эффект применён").to_string())
}

#[command]
async fn toggle_maximize_app(window: tauri::WebviewWindow) -> Result<bool, String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{IsZoomed, ShowWindow, SW_MAXIMIZE, SW_RESTORE};

    let hwnd = window.hwnd().ok().map(|h| HWND(h.0));
    let is_max = if let Some(h) = hwnd {
        unsafe { IsZoomed(h).as_bool() }
    } else {
        window.is_maximized().unwrap_or(false)
    };

    if is_max {
        if let Some(h) = hwnd {
            unsafe {
                let _ = ShowWindow(h, SW_RESTORE);
            }
        } else {
            let _ = window.unmaximize();
        }
        Ok(false)
    } else {
        if let Some(h) = hwnd {
            unsafe {
                let _ = ShowWindow(h, SW_MAXIMIZE);
            }
        } else {
            let _ = window.maximize();
        }
        Ok(true)
    }
}

/// Checks whether the app has at least one active child process running msedgewebview2.exe.
/// If AnVir Task Manager or user forcefully killed msedgewebview2.exe, this returns false.
fn has_live_webview_process() -> bool {
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::Threading::GetCurrentProcessId;

    let current_pid = unsafe { GetCurrentProcessId() };
    let snapshot = match unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) } {
        Ok(s) => s,
        Err(_) => return true, // Fail open if snapshot can't be created
    };

    let mut entry = PROCESSENTRY32W {
        dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
        ..Default::default()
    };

    let mut found = false;
    if unsafe { Process32FirstW(snapshot, &mut entry) }.is_ok() {
        loop {
            if entry.th32ParentProcessID == current_pid {
                // Slice up to the first null character to prevent reading garbage in fixed-size buffer:
                let len = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
                let name = String::from_utf16_lossy(&entry.szExeFile[..len]);
                if name.to_lowercase().contains("msedgewebview2.exe") {
                    found = true;
                    break;
                }
            }
            if unsafe { Process32NextW(snapshot, &mut entry) }.is_err() {
                break;
            }
        }
    }
    let _ = unsafe { windows::Win32::Foundation::CloseHandle(snapshot) };
    found
}

/// Fully destroys any dead/zombie window and spins up a brand new WebviewWindow
/// with a fresh WebView2 engine, restoring saved geometry.
///
/// CRITICAL (Round 9 from notes):
/// 1) Must NOT be synchronous: building right after old_win.destroy() causes:
///    - "a webview with label 'main' already exists" error (Tauri's AppManager removes
///      the label asynchronously via the Windows Event Loop upon WindowEvent::Destroyed).
///    - COM thread deadlock when initializing WebView2 inside an active Win32 callback.
/// 2) Destroying the only window leaves 0 active windows, causing Tao to fire
///    RunEvent::ExitRequested { code: None }. Calling api.prevent_exit() in app.run is
///    MANDATORY to keep the process alive!
pub fn restart_webview_window(app_handle: &tauri::AppHandle) {
    use std::sync::atomic::Ordering;
    use tauri::Manager;

    if IS_RESTARTING_UI.compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst).is_err() {
        return; // Guard against duplicate concurrent restart triggers
    }

    log::info!("restart_webview_window: starting UI reconstruction");

    // 1. Remember the current active URL from the old window (if still alive)
    let remembered_url = app_handle
        .get_webview_window("main")
        .and_then(|w| w.url().ok())
        .map(tauri::WebviewUrl::External);

    // 2. Save current placement BEFORE destroying the old window so resurrected window
    // appears at the exact position/size the user had it!
    if let Some(old_win) = app_handle.get_webview_window("main") {
        window_geom::save_current(&old_win);
        let _ = old_win.destroy();
    }

    let app = app_handle.clone();
    std::thread::spawn(move || {
        struct ResetGuard;
        impl Drop for ResetGuard {
            fn drop(&mut self) {
                std::thread::sleep(std::time::Duration::from_millis(500));
                IS_RESTARTING_UI.store(false, Ordering::SeqCst);
                log::info!("restart_webview_window: restart lock released");
            }
        }
        let _guard = ResetGuard;

        // 3. Wait for the event loop to process WindowEvent::Destroyed and clean
        // up the "main" label from Tauri's internal window/webview registry.
        let wait_start = std::time::Instant::now();
        while app.get_webview_window("main").is_some() && wait_start.elapsed() < std::time::Duration::from_secs(2) {
            std::thread::sleep(std::time::Duration::from_millis(25));
        }

        // Brief settling delay so WebView2/COM finishes releasing OS handles
        std::thread::sleep(std::time::Duration::from_millis(100));

        let geometry = window_geom::load().unwrap_or_else(window_geom::default_geometry);

        // 4. Resolve URL: preserve active route -> reachable devUrl in dev/debug -> WebviewUrl::default()
        let target_url = remembered_url.unwrap_or_else(|| {
            #[cfg(any(dev, debug_assertions))]
            if let Some(ref dev_url) = app.config().build.dev_url {
                if is_dev_server_running(dev_url) {
                    return tauri::WebviewUrl::External(dev_url.clone());
                } else {
                    log::warn!("Dev server at {} is unreachable; falling back to bundled frontend", dev_url);
                }
            }
            tauri::WebviewUrl::default()
        });

        log::info!("Rebuilding main window with target URL: {:?}", target_url);

        let builder = tauri::WebviewWindowBuilder::new(
            &app,
            "main",
            target_url,
        )
        .title("NTE Console Builder")
        .inner_size(geometry.width as f64, geometry.height as f64)
        .min_inner_size(window_geom::MIN_W as f64, window_geom::MIN_H as f64)
        .resizable(true)
        .fullscreen(false)
        .decorations(false)
        .transparent(true)
        .visible(false);

        match builder.build() {
            Ok(new_win) => {
                #[cfg(target_os = "windows")]
                {
                    let _ = apply_saved_vibrancy!(&new_win);
                }
                window_geom::apply_and_show(&new_win, geometry);
                let _ = new_win.show();
                let _ = new_win.set_focus();
                log::info!("Main window successfully recreated and restored");
            }
            Err(e) => {
                log::error!("Failed to recreate WebviewWindow: {}", e);
            }
        }
    });
}


#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .manage(TrayMenuState(std::sync::Mutex::new(None)))
        .on_window_event(|window, event| {
            use tauri::{Manager, WindowEvent};
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    // Save geometry while the window handle is still fully valid,
                    // before anything gets torn down.
                    window_geom::save_window(window);
                    if let Some(webview_window) = window.get_webview_window("main") {
                        window_geom::save_current(&webview_window);
                    }
                    let minimize = MINIMIZE_TO_TRAY.load(Ordering::SeqCst);
                    if minimize {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
                // Auto-healing: If msedgewebview2.exe was killed while the window
                // was in the background/sleep, unminimizing via Taskbar or Alt+Tab
                // focus checks process health and auto-resurrects transparently.
                WindowEvent::Focused(focused) => {
                    if *focused && !is_in_startup_grace_period() && !has_live_webview_process() {
                        restart_webview_window(window.app_handle());
                    }
                }
                _ => {}
            }
        })
        .setup(|app| {
            let _ = STARTUP_TIME.set(Instant::now());
            app.handle().plugin(
                tauri_plugin_log::Builder::default()
                    .level(if cfg!(debug_assertions) { log::LevelFilter::Info } else { log::LevelFilter::Warn })
                    .max_file_size(2 * 1024 * 1024) // 2 MB limit
                    .rotation_strategy(tauri_plugin_log::RotationStrategy::KeepSome(0)) // No archives, just wipe
                    .build(),
            )?;

            let quit_i = tauri::menu::MenuItem::with_id(
                app,
                "quit",
                i18n::tr("Quit", "Вихід", "Выход"),
                true,
                None::<&str>,
            )?;
            let show_i = tauri::menu::MenuItem::with_id(
                app,
                "show",
                i18n::tr("Show", "Показати", "Показать"),
                true,
                None::<&str>,
            )?;
            if let Some(state) = app.try_state::<TrayMenuState>() {
                if let Ok(mut guard) = state.0.lock() {
                    *guard = Some((show_i.clone(), quit_i.clone()));
                }
            }
            let menu = tauri::menu::Menu::with_items(app, &[&show_i, &quit_i])?;

            if let Some(icon) = app.default_window_icon().cloned() {
                let _ = tauri::tray::TrayIconBuilder::new()
                    .tooltip("NTE Console Builder")
                    .icon(icon)
                    .menu(&menu)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "quit" => {
                            if let Some(window) = app.get_webview_window("main") {
                                window_geom::save_current(&window);
                            }
                            app.exit(0);
                        }
                        "show" => {
                            show_window(app);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let tauri::tray::TrayIconEvent::Click {
                            button: tauri::tray::MouseButton::Left,
                            button_state: tauri::tray::MouseButtonState::Up,
                            ..
                        } = event {
                            show_window(tray.app_handle());
                        }
                    })
                    .build(app);
            }

            #[cfg(target_os = "windows")]
            {
                let watchdog_handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(2));
                    loop {
                        std::thread::sleep(std::time::Duration::from_millis(800));
                        if IS_RESTARTING_UI.load(std::sync::atomic::Ordering::SeqCst) {
                            continue;
                        }
                        if let Some(window) = watchdog_handle.get_webview_window("main") {
                            if !window_geom::is_hidden(&window) && window.is_visible().unwrap_or(false) {
                                if !has_live_webview_process() {
                                    std::thread::sleep(std::time::Duration::from_millis(250));
                                    if IS_RESTARTING_UI.load(std::sync::atomic::Ordering::SeqCst) {
                                        continue;
                                    }
                                    if !has_live_webview_process() {
                                        restart_webview_window(&watchdog_handle);
                                    }
                                }
                            }
                        }
                    }
                });
            }

            show_window(app.handle());
            #[cfg(target_os = "windows")]
            if let Some(w) = app.get_webview_window("main") {
                use window_vibrancy::{apply_acrylic, apply_mica};
                if apply_mica(&w, Some(true)).is_err() {
                    let _ = apply_acrylic(&w, Some((10, 11, 22, 170)));
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_app_language,
            get_app_language,
            generate_layouts,
            cancel_generation,
            save_solution_png,
            load_presets,
            save_presets,
            export_presets_dialog,
            read_dropped_preset_file,
            set_minimize_to_tray,
            get_minimize_to_tray,
            close_app,
            minimize_app,
            toggle_maximize_app,
            set_window_effect
        ]);

    let app = match builder.build(tauri::generate_context!()) {
        Ok(app) => app,
        Err(e) => {
            let msg = format!(
                "Microsoft Edge WebView2 Runtime is required to run the graphical interface.\n\n\
                The component is missing or corrupted on this system:\n{e}\n\n\
                Open the official Microsoft page to download WebView2 now?"
            );
            let title: Vec<u16> = "NTE Console Builder\0".encode_utf16().collect();
            let msg_w: Vec<u16> = format!("{msg}\0").encode_utf16().collect();

            let res = unsafe {
                windows::Win32::UI::WindowsAndMessaging::MessageBoxW(
                    None,
                    windows::core::PCWSTR::from_raw(msg_w.as_ptr()),
                    windows::core::PCWSTR::from_raw(title.as_ptr()),
                    windows::Win32::UI::WindowsAndMessaging::MB_YESNO | windows::Win32::UI::WindowsAndMessaging::MB_ICONERROR,
                )
            };

            if res == windows::Win32::UI::WindowsAndMessaging::IDYES {
                let op: Vec<u16> = "open\0".encode_utf16().collect();
                let url: Vec<u16> = "https://go.microsoft.com/fwlink/p/?LinkId=2124703\0".encode_utf16().collect();

                unsafe {
                    windows::Win32::UI::Shell::ShellExecuteW(
                        None,
                        windows::core::PCWSTR::from_raw(op.as_ptr()),
                        windows::core::PCWSTR::from_raw(url.as_ptr()),
                        None,
                        None,
                        windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL,
                    );
                }
            }
            panic!("error while running tauri application: {e}");
        }
    };

    app.run(|app_handle, event| {
        match event {
            // CRITICAL: When the window is destroyed during UI restart (restart_webview_window),
            // all windows are temporarily gone (windows.is_empty() == true).
            // Tauri emits RunEvent::ExitRequested with code: None.
            // If api.prevent_exit() is NOT called, Tao sets ControlFlow::Exit and
            // immediately kills the entire process!
            tauri::RunEvent::ExitRequested { code, api, .. } => {
                if code.is_none() {
                    let is_restarting = IS_RESTARTING_UI.load(std::sync::atomic::Ordering::SeqCst);
                    let minimize = MINIMIZE_TO_TRAY.load(std::sync::atomic::Ordering::SeqCst);
                    if is_restarting || minimize {
                        api.prevent_exit();
                    }
                }
            }
            // Covers the genuine-quit path. CloseRequested above already
            // saves geometry before this fires for normal window close;
            // this is the fallback for any other path that reaches RunEvent::Exit.
            tauri::RunEvent::Exit => {
                use tauri::Manager;
                if let Some(window) = app_handle.get_webview_window("main") {
                    window_geom::save_current(&window);
                }
            }
            _ => {}
        }
    });
}

/// Shows the window, safely handling:
/// 1. Self-healing restart if the underlying msedgewebview2.exe process was killed.
/// 2. Gated geometry application via window_geom::is_hidden(): reapplies saved
///    geometry ONLY when the window is actually hidden (SW_HIDE), avoiding
///    clobbering an already-visible or merely-minimized window's maximized state.
pub fn show_window(app_handle: &tauri::AppHandle) {
    use tauri::Manager;
    let window_opt = app_handle.get_webview_window("main");

    // 1. If window doesn't exist:
    let window = match window_opt {
        Some(w) => w,
        None => {
            restart_webview_window(app_handle);
            return;
        }
    };

    // 2. If webview process was killed (and not in initial startup grace period):
    if !is_in_startup_grace_period() && !has_live_webview_process() {
        restart_webview_window(app_handle);
        return;
    }

    #[cfg(target_os = "windows")]
    {
        let _ = apply_saved_vibrancy!(&window);
    }

    if window_geom::is_hidden(&window) {
        let geometry = window_geom::load().unwrap_or_else(window_geom::default_geometry);
        window_geom::apply_and_show(&window, geometry);
    } else {
        // Already visible, or merely OS-minimized via the taskbar — its own
        // current placement (e.g. maximized) is authoritative and must not
        // be clobbered by a possibly-stale saved geometry.
        let _ = window.unminimize();
    }
    // Covers a monitor disconnect/arrangement change that happened while the window sat
    // hidden in the tray or merely minimized:
    if window_geom::ensure_on_screen(&window) {
        let _ = window.show();
    }
    // ShowWindow(SW_SHOW) on an already-visible window is a documented
    // no-op, and re-syncs tao's internal visibility cache.
    let _ = window.show();
    let _ = window.set_focus();
}


#[cfg(test)]
mod tests {
    use super::*;

    fn active_mask(rows: usize, cols: usize) -> Vec<Vec<bool>> {
        vec![vec![true; cols]; rows]
    }

    // --- Reference solver (the pre-bitboard "Variant A" implementation),
    // kept test-only as a correctness oracle for the bitboard rewrite. Iterates
    // each shape's precomputed anchors in a fixed array order, with a
    // start_idx carried forward across consecutive identical shape ids to
    // avoid generating the same board via multiple orderings of
    // interchangeable pieces. Slower (no exact-cover-with-slack, no lowest-
    // empty-cell ordering) but simple enough to trust by inspection alone.
    #[allow(clippy::too_many_arguments)]
    fn solve_reference(
        shape_index: usize,
        start_pos: usize,
        shapes_to_place: &[usize],
        cols: usize,
        rows: usize,
        board_mask: &[Vec<bool>],
        limit: usize,
        grid: &mut Vec<Vec<Option<(i32, i32)>>>,
        results: &mut Vec<Vec<Vec<Option<(i32, i32)>>>>,
        bounds: &[(usize, usize); 12],
        total: usize,
    ) {
        if results.len() >= limit {
            return;
        }
        if shape_index == shapes_to_place.len() {
            results.push(grid.clone());
            return;
        }
        let current_shape_id = shapes_to_place[shape_index];
        let start_p = if shape_index > 0 && current_shape_id == shapes_to_place[shape_index - 1] {
            start_pos
        } else {
            0
        };
        for p in start_p..total {
            if results.len() >= limit {
                break;
            }
            let bx = p % cols;
            let by = p / cols;
            let (max_x, max_y) = bounds[current_shape_id];
            if bx + max_x >= cols || by + max_y >= rows {
                continue;
            }
            let mut can_place = true;
            for &(dx, dy) in SHAPES[current_shape_id].cells {
                let (nx, ny) = (bx + dx, by + dy);
                if !board_mask[ny][nx] || grid[ny][nx].is_some() {
                    can_place = false;
                    break;
                }
            }
            if can_place {
                for &(dx, dy) in SHAPES[current_shape_id].cells {
                    grid[by + dy][bx + dx] = Some((current_shape_id as i32, shape_index as i32));
                }
                solve_reference(shape_index + 1, p + 1, shapes_to_place, cols, rows, board_mask, limit, grid, results, bounds, total);
                for &(dx, dy) in SHAPES[current_shape_id].cells {
                    grid[by + dy][bx + dx] = None;
                }
            }
        }
    }

    fn run_solver_reference(
        shapes_to_place: &[usize],
        cols: usize,
        rows: usize,
        board_mask: &[Vec<bool>],
        limit: usize,
    ) -> Vec<Vec<Vec<Option<(i32, i32)>>>> {
        let mut grid = vec![vec![None; cols]; rows];
        let mut results = Vec::new();
        let bounds = shape_bounds();
        solve_reference(0, 0, shapes_to_place, cols, rows, board_mask, limit, &mut grid, &mut results, bounds, cols * rows);
        results
    }

    /// Asserts `layout` is internally consistent regardless of what was
    /// requested: every filled cell is active, and every placed piece's
    /// cells match its own shape's cell offsets up to translation (which,
    /// combined with each cell holding at most one `Some(..)`, rules out
    /// overlaps). Returns the per-shape instance counts actually placed, for
    /// callers that want to additionally check the composition.
    fn assert_layout_geometry_valid(layout: &[Vec<Option<(i32, i32)>>], board_mask: &[Vec<bool>]) -> [usize; 12] {
        let rows = layout.len();
        let cols = layout[0].len();
        let mut cell_counts = [0usize; 12];
        let mut by_instance: HashMap<(i32, i32), Vec<(usize, usize)>> = HashMap::new();
        for r in 0..rows {
            for c in 0..cols {
                if let Some((sid, instance)) = layout[r][c] {
                    assert!(board_mask[r][c], "filled cell ({r},{c}) is not active");
                    cell_counts[sid as usize] += 1;
                    by_instance.entry((sid, instance)).or_default().push((r, c));
                }
            }
        }
        for ((sid, _instance), cells) in &by_instance {
            let shape = &SHAPES[*sid as usize];
            assert_eq!(cells.len(), shape.cells.len(), "instance of shape {sid} has the wrong cell count");
            let min_r = cells.iter().map(|&(r, _)| r).min().unwrap();
            let min_c = cells.iter().map(|&(_, c)| c).min().unwrap();
            let mut got: Vec<(usize, usize)> = cells.iter().map(|&(r, c)| (c - min_c, r - min_r)).collect();
            let mut want: Vec<(usize, usize)> = shape.cells.to_vec();
            got.sort_unstable();
            want.sort_unstable();
            assert_eq!(got, want, "instance of shape {sid} doesn't match its own shape's cell offsets");
        }
        let mut placed = [0usize; 12];
        for sid in 0..12 {
            placed[sid] = cell_counts[sid] / SHAPES[sid].cells.len().max(1);
        }
        placed
    }

    /// Like `assert_layout_geometry_valid`, but also checks the placed
    /// composition exactly matches the requested `shapes_to_place` multiset.
    fn assert_layout_valid(layout: &[Vec<Option<(i32, i32)>>], shapes_to_place: &[usize], board_mask: &[Vec<bool>]) {
        let placed = assert_layout_geometry_valid(layout, board_mask);
        let mut expected_counts = [0usize; 12];
        for &sid in shapes_to_place {
            expected_counts[sid] += 1;
        }
        assert_eq!(placed, expected_counts, "shape count mismatch");
    }

    // Differential test: for a handful of hand-picked small boards/multisets
    // (not randomized, so failures are always reproducible), the bitboard
    // solver must agree with the reference solver on *feasibility* — this
    // is what would catch the exact-cover-vs-exact-cover-with-slack class of
    // bug (the new solver wrongly returning empty, or wrongly non-empty,
    // for a case the simple reference implementation gets right by
    // inspection).
    #[test]
    fn matches_reference_solver_on_feasibility() {
        let cases: Vec<(Vec<Vec<bool>>, Vec<usize>)> = vec![
            // Exact cover, no slack.
            (active_mask(2, 4), vec![8, 8]),
            // Slack of 2 (the ambiguous-anchor case from
            // places_shape_with_masked_anchor_cell).
            (active_mask(2, 3), vec![5]),
            // Ring with a hole, exact cover via mixed orientations.
            (vec![vec![true, true, true], vec![true, false, true], vec![true, true, true]], vec![0, 1, 0, 1]),
            // Infeasible: more piece-cells than active cells.
            (active_mask(2, 2), vec![8, 8]),
            // Infeasible: a piece that structurally cannot fit any active
            // region (single isolated cell can't hold a 2-cell piece).
            (vec![vec![true, false], vec![false, false]], vec![0]),
        ];

        for (mask, shapes) in cases {
            let rows = mask.len();
            let cols = mask[0].len();
            let anchors = compute_valid_anchors(cols, rows, &mask);
            let placements = compute_placements(cols, rows, &anchors);
            let new_result = run_solver(&shapes, cols, &mask, &placements, 1, None);

            let mut sorted_shapes = shapes.clone();
            sorted_shapes.sort_unstable();
            let reference_result = run_solver_reference(&sorted_shapes, cols, rows, &mask, 1);

            assert_eq!(
                new_result.is_empty(),
                reference_result.is_empty(),
                "feasibility mismatch for mask {mask:?} shapes {shapes:?}: new={} reference={}",
                new_result.len(),
                reference_result.len(),
            );
            if let Some(layout) = new_result.into_iter().next() {
                assert_layout_valid(&layout, &shapes, &mask);
            }
        }
    }

    // Regression test for the anchor-cell bug: shapes 5, 10 and 11 don't
    // include offset (0,0) among their own cells, so the placement anchor
    // (bx, by) is not itself part of the shape. The solver used to require
    // board_mask[by][bx] to be active anyway, which silently rejected valid
    // placements whenever that unrelated anchor cell was masked out.
    #[test]
    fn places_shape_with_masked_anchor_cell() {
        // 3 cols x 2 rows, top-left cell (0,0) excluded from the board.
        // Shape 5 cells = [(1,0),(0,1),(1,1)]; anchored at (0,0) it only
        // touches (1,0),(0,1),(1,1) — all active — so this must be placeable.
        let mut mask = active_mask(2, 3);
        mask[0][0] = false;

        let anchors = compute_valid_anchors(3, 2, &mask);
        let placements = compute_placements(3, 2, &anchors);
        let results = run_solver(&[5], 3, &mask, &placements, 1, None);
        assert_eq!(results.len(), 1, "shape 5 should be placeable despite its masked anchor cell");
        assert_eq!(results[0][0][1], Some((5, 0)));
        assert_eq!(results[0][1][0], Some((5, 0)));
        assert_eq!(results[0][1][1], Some((5, 0)));
        assert!(results[0][0][0].is_none());
    }

    #[test]
    fn shapes_10_and_11_also_place_with_masked_anchor() {
        // Shape 10 cells = [(1,0),(1,1),(0,1),(0,2)], needs a 2x3 box.
        let mut mask10 = active_mask(3, 2);
        mask10[0][0] = false;
        let anchors10 = compute_valid_anchors(2, 3, &mask10);
        let placements10 = compute_placements(2, 3, &anchors10);
        let results10 = run_solver(&[10], 2, &mask10, &placements10, 1, None);
        assert_eq!(results10.len(), 1, "shape 10 should be placeable despite its masked anchor cell");

        // Shape 11 cells = [(0,1),(1,1),(1,0),(2,0)], needs a 3x2 box.
        let mut mask11 = active_mask(2, 3);
        mask11[0][0] = false;
        let anchors11 = compute_valid_anchors(3, 2, &mask11);
        let placements11 = compute_placements(3, 2, &anchors11);
        let results11 = run_solver(&[11], 3, &mask11, &placements11, 1, None);
        assert_eq!(results11.len(), 1, "shape 11 should be placeable despite its masked anchor cell");
    }

    // generate_layouts_combined with limit=1 per combo (current code) must
    // still find a layout for every board that is solvable at all — i.e. the
    // per-combo dedup-by-first-result change must not lose any composition
    // that the old exhaustive-then-dedup approach would have found.
    #[test]
    fn full_board_still_solves_after_limit_one_change() {
        // 4x2 board, tiled entirely by two horizontal 4-cell shapes (id 8).
        let mask = active_mask(2, 4);
        let mut specific = HashMap::new();
        specific.insert("8".to_string(), 2u32);
        let quotas = HashMap::new();

        let no_excluded = [false; 12];
        let (layouts, _) = generate_layouts_combined(&specific, &quotas, &no_excluded, 4, 2, &mask, 2.0, None, false);
        assert_eq!(layouts.len(), 1);
        for row in &layouts[0] {
            for cell in row {
                assert!(cell.is_some());
            }
        }
        assert_layout_valid(&layouts[0], &[8, 8], &mask);
    }

    // compute_valid_anchors should list exactly the anchors where a shape's
    // cells all fall on active board cells, regardless of occupancy (which
    // it deliberately doesn't know about) — and nothing else.
    #[test]
    fn valid_anchors_match_board_mask_exactly() {
        // 3x2 board, top-left cell masked out.
        let mut mask = active_mask(2, 3);
        mask[0][0] = false;
        let anchors = compute_valid_anchors(3, 2, &mask);

        // Shape 0 ("Type 2-1") cells = [(0,0),(0,1)]: needs both (bx,by) and
        // (bx,by+1) active. Valid anchors on this board: (1,0) and (2,0)
        // (p = by*cols+bx = 1 and 2). Anchor (0,0) is invalid because cell
        // (0,0) itself is masked out.
        let mut expected = vec![1usize, 2];
        let mut actual = anchors[0].clone();
        expected.sort_unstable();
        actual.sort_unstable();
        assert_eq!(actual, expected);
    }

    // Regression for the valid_anchors optimization: a hole in the middle
    // of the board (not just at an anchor position) must still be routed
    // around correctly by the occupancy-only check that replaced the old
    // per-attempt board_mask check.
    #[test]
    fn generates_around_an_internal_hole() {
        // 3x3 board with the center cell excluded — 8 active cells forming a
        // ring. Tileable with a mix of horizontal/vertical 2-cell pieces
        // (e.g. two horizontal + two vertical dominoes around the ring),
        // but NOT with only-vertical or only-horizontal pieces — so use a
        // type quota (any Type 2 module) rather than forcing one shape id,
        // letting the solver pick whichever orientation each spot needs.
        let mut mask = active_mask(3, 3);
        mask[1][1] = false;
        let specific = HashMap::new();
        let mut quotas = HashMap::new();
        quotas.insert("2".to_string(), "4".to_string());

        let no_excluded = [false; 12];
        let (layouts, _) = generate_layouts_combined(&specific, &quotas, &no_excluded, 3, 3, &mask, 2.0, None, false);
        assert_eq!(layouts.len(), 1);
        for (r, row) in layouts[0].iter().enumerate() {
            for (c, cell) in row.iter().enumerate() {
                if r == 1 && c == 1 {
                    assert!(cell.is_none(), "masked-out center cell must stay empty");
                } else {
                    assert!(cell.is_some(), "every active cell must be covered");
                }
            }
        }
        // Composition isn't fixed to one specific shape list here (any mix
        // of the two Type-2 orientations totaling 4 pieces is acceptable),
        // so only check geometry, not an exact expected shapes_to_place.
        let placed = assert_layout_geometry_valid(&layouts[0], &mask);
        let type2_total: usize = placed[0] + placed[1];
        assert_eq!(type2_total, 4, "expected exactly 4 Type-2 pieces total");
    }

    #[test]
    fn accepts_multiple_max_quotas() {
        let mask = active_mask(2, 2);
        let specific = HashMap::new();
        let mut quotas = HashMap::new();
        quotas.insert("2".to_string(), "Max".to_string());
        quotas.insert("3".to_string(), "Max".to_string());
        let js_layouts = tauri::async_runtime::block_on(generate_layouts(specific, quotas, None, 2, 2, mask, 2.0, false));
        assert!(js_layouts.is_ok());
    }

    #[test]
    fn rejects_out_of_range_board_size() {
        let mask = active_mask(1, 1);
        let result = tauri::async_runtime::block_on(generate_layouts(HashMap::new(), HashMap::new(), None, 0, 1, mask, 2.0, false));
        assert!(result.is_err());
    }

    #[test]
    fn rejects_mismatched_board_mask_dimensions() {
        let mask = active_mask(2, 2); // 2x2, but we claim 3x3 below
        let result = tauri::async_runtime::block_on(generate_layouts(HashMap::new(), HashMap::new(), None, 3, 3, mask, 2.0, false));
        assert!(result.is_err());
    }

    #[test]
    fn rejects_unknown_shape_id() {
        let mask = active_mask(2, 2);
        let mut specific = HashMap::new();
        specific.insert("99".to_string(), 1u32);
        let result = tauri::async_runtime::block_on(generate_layouts(specific, HashMap::new(), None, 2, 2, mask, 2.0, false));
        assert!(result.is_err());
    }

    #[test]
    fn excludes_banned_shapes_before_generation() {
        let mask = active_mask(2, 4); // 4 cols x 2 rows = 8 cells
        let res = tauri::async_runtime::block_on(generate_layouts(
            HashMap::new(),
            HashMap::new(),
            Some(vec![0]),
            4,
            2,
            mask,
            2.0,
            false,
        ))
        .expect("generation should succeed");
        assert!(!res.layouts.is_empty());
        for layout in &res.layouts {
            for row in layout {
                for cell in row {
                    if !cell.is_empty() {
                        assert_ne!(cell[0], 0, "excluded shape 0 must never appear in results");
                    }
                }
            }
        }
    }

    #[test]
    fn benchmark_generation() {
        let mask6 = active_mask(6, 6);
        let specific = HashMap::new();
        let mut quotas = HashMap::new();
        quotas.insert("2".to_string(), "0".to_string());
        quotas.insert("3".to_string(), "0".to_string());
        quotas.insert("4".to_string(), "0".to_string());
        let no_excluded = [false; 12];

        let t0 = Instant::now();
        let (res_st, _) = generate_layouts_combined(&specific, &quotas, &no_excluded, 6, 6, &mask6, 5.0, None, false);
        let dt_st = t0.elapsed();
        println!("6x6 all unblocked ST: {} layouts in {:?}", res_st.len(), dt_st);

        let t1 = Instant::now();
        let (res_mt, _) = generate_layouts_combined(&specific, &quotas, &no_excluded, 6, 6, &mask6, 5.0, None, true);
        let dt_mt = t1.elapsed();
        println!("6x6 all unblocked MT: {} layouts in {:?}", res_mt.len(), dt_mt);

        let mut max_quotas = HashMap::new();
        max_quotas.insert("2".to_string(), "Max".to_string());
        let t2 = Instant::now();
        let (res_max, _) = generate_layouts_combined(&specific, &max_quotas, &no_excluded, 6, 6, &mask6, 5.0, None, true);
        let dt_max = t2.elapsed();
        println!("6x6 Max Type 2 MT: {} layouts in {:?}", res_max.len(), dt_max);

        let mask8 = active_mask(8, 8);
        let t3 = Instant::now();
        let (res8, _) = generate_layouts_combined(&specific, &quotas, &no_excluded, 8, 8, &mask8, 5.0, None, true);
        let dt8 = t3.elapsed();
        println!("8x8 all unblocked MT: {} layouts in {:?}", res8.len(), dt8);

        let mut mask10 = active_mask(10, 10);
        for r in 3..7 {
            for c in 3..7 {
                mask10[r][c] = false;
            }
        }
        let t4 = Instant::now();
        let (res10, _) = generate_layouts_combined(&specific, &quotas, &no_excluded, 10, 10, &mask10, 5.0, None, true);
        let dt10 = t4.elapsed();
        println!("10x10 ring (84 cells) MT: {} layouts in {:?}", res10.len(), dt10);
    }

    #[test]
    fn test_multi_max_quotas_support() {
        let mut quotas = HashMap::new();
        quotas.insert("4".to_string(), "Max".to_string());
        quotas.insert("3".to_string(), "Max".to_string());
        quotas.insert("2".to_string(), "Max".to_string());

        let mask = active_mask(4, 5); // rows=4, cols=5 (20 cells)
        let res = tauri::async_runtime::block_on(generate_layouts(
            HashMap::new(),
            quotas,
            None,
            5,
            4,
            mask,
            5.0,
            true,
        ));

        assert!(res.is_ok(), "Multi-Max quotas must succeed without errors: {:?}", res.err());
        let gen = res.unwrap();
        assert!(!gen.layouts.is_empty(), "Must find valid layouts with multi-Max quotas");
        println!("✅ test_multi_max_quotas_support in nteconsolebuilder succeeded with {} layouts", gen.layouts.len());
    }
}


