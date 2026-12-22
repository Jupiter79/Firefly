'use strict';

const os = require('node:os');
const { Server } = require('socket.io');

function sampleCpuTimes() {
    const cpus = os.cpus();
    let idle = 0;
    let total = 0;
    for (const cpu of cpus) {
        for (const t of Object.values(cpu.times)) total += t;
        idle += cpu.times.idle;
    }
    return { idle, total };
}

function parseCookieHeader(header) {
    const out = {};
    if (!header) return out;
    for (const part of String(header).split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
    return out;
}

function isLoopbackAddress(addr) {
    if (!addr) return false;
    return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function attachSocket(httpServer, client) {
    const io = new Server(httpServer, {
        cors: { origin: true, credentials: true },
    });

    io.on('connection', async (socket) => {
        const cookies = parseCookieHeader(socket.handshake.headers?.cookie);
        const sessionId = socket.handshake.query?.session_id || cookies.session_id;
        const isLocal =
            client.config.web.localPanelAutoLogin &&
            isLoopbackAddress(socket.handshake.address || socket.conn?.remoteAddress);

        try {
            let authorized = false;
            if (sessionId) {
                const session = await client.db.webSessions.getById(String(sessionId));
                if (session) authorized = true;
            }
            if (!authorized && isLocal) authorized = true;
            if (!authorized) {
                socket.disconnect(true);
                return;
            }

            const sendInitial = async () => {
                const logs = await client.db.log.listAll(200);
                socket.emit('newLog', {
                    count: logs.length,
                    guildCount: client.guilds.cache.size,
                    commands: logs,
                });
                if (client.broadcastService) {
                    socket.emit('broadcastProgress', client.broadcastService.getStatus());
                }
            };

            await sendInitial();
            socket.on('loadAll', () => sendInitial().catch(() => null));
        } catch {
            socket.disconnect(true);
        }
    });

    let prevCpu = sampleCpuTimes();
    const statsTimer = setInterval(() => {
        if (io.engine.clientsCount === 0) return;

        const currCpu = sampleCpuTimes();
        const idleDelta = currCpu.idle - prevCpu.idle;
        const totalDelta = currCpu.total - prevCpu.total;
        prevCpu = currCpu;
        const cpuUsedPercentage =
            totalDelta > 0 ? Number((((totalDelta - idleDelta) / totalDelta) * 100).toFixed(2)) : 0;

        const totalMb = os.totalmem() / (1024 * 1024);
        const freeMb = os.freemem() / (1024 * 1024);
        const usedMb = totalMb - freeMb;

        io.emit('newStats', {
            cpuUsedPercentage,
            memory: {
                usedPercentage: Number(((usedMb / totalMb) * 100).toFixed(2)),
                totalMb: Number(totalMb.toFixed(2)),
                usedMb: Number(usedMb.toFixed(2)),
            },
            ping: Math.round(client.ws.ping),
            uptimeMs: client.uptime || 0,
            guilds: client.guilds.cache.size,
        });
    }, 1000);
    if (typeof statsTimer.unref === 'function') statsTimer.unref();

    return {
        io,
        emit(event, payload) {
            io.emit(event, payload);
        },
        emitLog(row) {
            io.emit('newLog', { count: 1, commands: [row] });
        },
        close() {
            clearInterval(statsTimer);
            io.close();
        },
    };
}

module.exports = attachSocket;
