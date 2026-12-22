'use strict';

function createLoggerService(client) {
    async function logEvent(code, msg, timestamp = new Date()) {
        try {
            const row = await client.db.log.add(code, msg, timestamp);
            if (client.socket && typeof client.socket.emitLog === 'function') {
                client.socket.emitLog(row);
            }
            return row;
        } catch (err) {
            console.error('[Log] Failed to write log entry:', err.message);
            return null;
        }
    }

    return { logEvent };
}

module.exports = createLoggerService;
