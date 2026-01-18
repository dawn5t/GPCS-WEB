import { createI18n } from "vue-i18n"
import en from "./en.json"
import zh from "./zh.json"

function getBrowserLocale() {
    const userLang = navigator.language || navigator.userLanguage;
    return userLang.split('-')[0];
}

const availableLocales = ['en', 'zh'];
const browserLocale = getBrowserLocale();
const defaultLocale = 'en';
const initialLocale = availableLocales.includes(browserLocale) ? browserLocale : defaultLocale;

export default createI18n({
    locale: initialLocale,
    fallbackLocale: defaultLocale,
    legacy: false,
    globalInjection: true,
    messages: {
        en, 
        zh
    }
})
