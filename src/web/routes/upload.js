'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const { makeId } = require('../../utils/discord');

const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

module.exports = (client) => {
    const router = express.Router();
    const staticRoot = path.join(__dirname, '..', 'static', 'fileUpload');
    const filesDir = path.join(staticRoot, 'files');
    fs.mkdirSync(filesDir, { recursive: true });

    const storage = multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, filesDir),
        filename: (_req, file, cb) => {
            const ext = path.extname(file.originalname).toLowerCase();
            cb(null, `${makeId(8)}${ext}`);
        },
    });

    const upload = multer({
        storage,
        fileFilter: (_req, file, cb) => {
            const ext = path.extname(file.originalname).toLowerCase();
            if (!ALLOWED_EXTS.includes(ext)) {
                return cb(new Error('Only images are allowed!'));
            }
            cb(null, true);
        },
        limits: { fileSize: 1024 * 1024 * 50 },
    });

    router.post('/upload', (req, res) => {
        upload.single('file')(req, res, async (err) => {
            if (err) {
                return res.status(400).send(typeof err === 'string' ? err : err.message);
            }
            if (!req.file) {
                return res.status(400).send('No file uploaded!');
            }
            let ip = req.socket.remoteAddress || '';
            if (ip.startsWith('::ffff:')) ip = ip.slice(7);
            try {
                await client.db.webFileUploads.add(req.file.filename, ip);
            } catch (dbErr) {
                console.error('[Upload DB]', dbErr.message);
            }
            const base = req.baseUrl || '';
            res.redirect(`${base}/${req.file.filename}`);
        });
    });

    router.use(express.static(filesDir));
    router.get('/', (_req, res) => res.sendFile(path.join(staticRoot, 'index.html')));
    router.use((_req, res) => res.status(404).sendFile(path.join(__dirname, '..', 'static', '404.html')));

    return router;
};
