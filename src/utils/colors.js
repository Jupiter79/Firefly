'use strict';

const reset = '\x1b[0m';
const wrap = (code) => (s) => `${code}${s}${reset}`;

module.exports = {
    green: wrap('\x1b[92m'),
    red: wrap('\x1b[91m'),
    yellow: wrap('\x1b[93m'),
    cyan: wrap('\x1b[96m'),
    gray: wrap('\x1b[90m'),
    bgGreenWhite: (s) => `\x1b[42m\x1b[97m ${s} ${reset}`,
    bgRedWhite: (s) => `\x1b[41m\x1b[97m ${s} ${reset}`,
};
