'use strict';

const fs = require('node:fs');
const path = require('node:path');
const StringSimilarity = require('string-similarity');

const VALID_LANGUAGES = [
    { name: '🇺🇸 English [DEFAULT]', value: 'en' },
    { name: '🇮🇩 Indonesian (Bahasa Indonesia)', value: 'id' },
    { name: '🇩🇰 Danish (Dansk)', value: 'da' },
    { name: '🇩🇪 German (Deutsch)', value: 'de' },
    { name: '🇪🇸 Spanish (Español)', value: 'es-ES' },
    { name: '🇫🇷 French (Français)', value: 'fr' },
    { name: '🇭🇷 Croatian (Hrvatski)', value: 'hr' },
    { name: '🇮🇹 Italian (Italiano)', value: 'it' },
    { name: '🇱🇹 Lithuanian (Lietuviškai)', value: 'lt' },
    { name: '🇭🇺 Hungarian (Magyar)', value: 'hu' },
    { name: '🇳🇱 Dutch (Nederlands)', value: 'nl' },
    { name: '🇳🇴 Norwegian (Norsk)', value: 'no' },
    { name: '🇵🇱 Polish (Polski)', value: 'pl' },
    { name: '🇧🇷 Portuguese, Brazilian (Português do Brasil)', value: 'pt-BR' },
    { name: '🇷🇴 Romanian, Romania (Română)', value: 'ro' },
    { name: '🇫🇮 Finnish (Suomi)', value: 'fi' },
    { name: '🇸🇪 Swedish (Svenska)', value: 'sv-SE' },
    { name: '🇻🇳 Vietnamese (Tiếng Việt)', value: 'vi' },
    { name: '🇹🇷 Turkish (Türkçe)', value: 'tr' },
    { name: '🇨🇿 Czech (Čeština)', value: 'cs' },
    { name: '🇬🇷 Greek (Ελληνικά)', value: 'el' },
    { name: '🇧🇬 Bulgarian (български)', value: 'bg' },
    { name: '🇷🇺 Russian (Pусский)', value: 'ru' },
    { name: '🇺🇦 Ukrainian (Українська)', value: 'uk' },
    { name: '🇮🇳 Hindi (हिन्दी)', value: 'hi' },
    { name: '🇹🇭 Thai (ไทย)', value: 'th' },
    { name: '🇨🇳 Chinese, China (中文)', value: 'zh-CN' },
    { name: '🇯🇵 Japanese (日本語)', value: 'ja' },
    { name: '🇹🇼 Chinese, Taiwan (繁體中文)', value: 'zh-TW' },
    { name: '🇰🇷 Korean (한국어)', value: 'ko' },
];

const LANGUAGES = { list: [] };
const EVENT_META = {};
const COMMAND_META = {};
let initialized = false;

function init() {
    if (initialized) return;
    const translationsDir = path.join(__dirname, 'translations');
    const files = fs.readdirSync(translationsDir).filter((f) => f.endsWith('.json'));

    LANGUAGES.list = files.map((f) => f.replace(/\.json$/, ''));
    for (const file of files) {
        const name = file.replace(/\.json$/, '');
        LANGUAGES[name] = require(path.join(translationsDir, file));
    }

    for (const lang of LANGUAGES.list) {
        const data = LANGUAGES[lang];
        if (data.events) {
            for (const [evName, evVal] of Object.entries(data.events)) {
                if (!EVENT_META[evName]) EVENT_META[evName] = {};
                EVENT_META[evName][lang] = evVal;
            }
        }
        if (lang !== 'default' && data.commands) {
            for (const [cmdName, cmdVal] of Object.entries(data.commands)) {
                if (!cmdVal?.meta) continue;
                if (!COMMAND_META[cmdName]) COMMAND_META[cmdName] = {};
                for (const [metaKey, metaVal] of Object.entries(cmdVal.meta)) {
                    if (!metaVal) continue;
                    if (!COMMAND_META[cmdName][metaKey]) COMMAND_META[cmdName][metaKey] = {};
                    COMMAND_META[cmdName][metaKey][lang] = metaVal;
                }
            }
        }
    }

    global.LANGUAGES = LANGUAGES;
    global.EVENT_META = EVENT_META;
    global.COMMAND_META = COMMAND_META;
    global.VALID_LANGUAGES = VALID_LANGUAGES;
    initialized = true;
}

function getLangData(code) {
    if (!initialized) init();
    const key = !code || code === 'en' ? 'default' : code;
    return LANGUAGES[key] || LANGUAGES.default;
}

function getUsedLanguage(guildData, locale) {
    if (!initialized) init();
    if (guildData?.language) {
        return getLangData(guildData.language);
    }
    if (locale && LANGUAGES.list.includes(locale)) {
        return LANGUAGES[locale];
    }
    return LANGUAGES.default;
}

function getEventTranslation(eventName, langCode) {
    if (!initialized) init();
    const key = !langCode || langCode === 'en' ? 'default' : langCode;
    return EVENT_META[eventName]?.[key] || EVENT_META[eventName]?.default || null;
}

function getCommandMeta(cmdName, metaKey) {
    if (!initialized) init();
    return COMMAND_META[cmdName]?.[metaKey] || {};
}

function getBestSearchResults(userInput, limit = 5) {
    const query = String(userInput || '').trim();
    if (!query) {
        return VALID_LANGUAGES.slice(0, limit).map((x) => ({
            name: x.name.split(' ').slice(1).join(' '),
            value: x.value,
        }));
    }

    return VALID_LANGUAGES.map((x) => {
        const nameScore = StringSimilarity.compareTwoStrings(query.toLowerCase(), x.name.toLowerCase());
        const valScore = StringSimilarity.compareTwoStrings(query.toLowerCase(), x.value.toLowerCase());
        const label = x.name.split(' ').slice(1).join(' ');
        return { value: x.value, score: Math.max(nameScore, valScore), name: label };
    })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(({ name, value }) => ({ name, value }));
}

function getLanguageDisplayName(code) {
    return VALID_LANGUAGES.find((x) => x.value === code)?.name || VALID_LANGUAGES[0].name;
}

module.exports = {
    VALID_LANGUAGES,
    LANGUAGES,
    EVENT_META,
    COMMAND_META,
    init,
    getLangData,
    getUsedLanguage,
    getEventTranslation,
    getCommandMeta,
    getBestSearchResults,
    getLanguageDisplayName,
};
