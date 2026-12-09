use std::sync::atomic::{AtomicU8, Ordering};

/// Supported UI & backend message languages.
///
/// Defaults strictly to [`AppLang::En`] on startup until the frontend
/// explicitly sets a persisted or user-selected language.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum AppLang {
    En = 0,
    Uk = 1,
    Ru = 2,
}

impl AppLang {
    pub fn as_code(self) -> &'static str {
        match self {
            Self::En => "en",
            Self::Uk => "uk",
            Self::Ru => "ru",
        }
    }
}

static CURRENT_LANG: AtomicU8 = AtomicU8::new(AppLang::En as u8);

pub fn parse_lang(code: &str) -> AppLang {
    match code.trim().to_ascii_lowercase().as_str() {
        "uk" | "uk-ua" | "ua" => AppLang::Uk,
        "ru" | "ru-ru" => AppLang::Ru,
        _ => AppLang::En,
    }
}

pub fn set_lang(code: &str) -> AppLang {
    let parsed = parse_lang(code);
    CURRENT_LANG.store(parsed as u8, Ordering::SeqCst);
    parsed
}

pub fn current_lang() -> AppLang {
    match CURRENT_LANG.load(Ordering::SeqCst) {
        1 => AppLang::Uk,
        2 => AppLang::Ru,
        _ => AppLang::En,
    }
}

/// Select a localized string matching the active backend language.
#[inline]
pub fn tr<'a>(en: &'a str, uk: &'a str, ru: &'a str) -> &'a str {
    match current_lang() {
        AppLang::En => en,
        AppLang::Uk => uk,
        AppLang::Ru => ru,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn language_defaults_to_english_and_parses_variants() {
        assert_eq!(parse_lang(""), AppLang::En);
        assert_eq!(parse_lang("en"), AppLang::En);
        assert_eq!(parse_lang("en-US"), AppLang::En);
        assert_eq!(parse_lang("fr"), AppLang::En);
        assert_eq!(parse_lang("uk"), AppLang::Uk);
        assert_eq!(parse_lang("uk-UA"), AppLang::Uk);
        assert_eq!(parse_lang("ua"), AppLang::Uk);
        assert_eq!(parse_lang("ru"), AppLang::Ru);
        assert_eq!(parse_lang("RU-ru"), AppLang::Ru);
    }

    #[test]
    fn set_lang_switches_translated_strings() {
        let prev = current_lang();
        set_lang("en");
        assert_eq!(current_lang(), AppLang::En);
        assert_eq!(tr("Show", "Показати", "Показать"), "Show");

        set_lang("uk");
        assert_eq!(current_lang(), AppLang::Uk);
        assert_eq!(tr("Show", "Показати", "Показать"), "Показати");

        set_lang("ru");
        assert_eq!(current_lang(), AppLang::Ru);
        assert_eq!(tr("Show", "Показати", "Показать"), "Показать");

        set_lang(prev.as_code());
    }
}
