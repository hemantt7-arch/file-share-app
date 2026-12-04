
const express = require('express');
const multer = require('multer');
const { v4: uuidv4, validate: isUUID } = require('uuid');
const cloudinary = require('cloudinary').v2;
const archiver = require('archiver');
const path = require('path');
const { Readable } = require('stream');

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || 'https://file-share-app-pz3k.onrender.com';

// CLOUDINARY CONFIGURATION
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// FILE UPLOAD CONFIGURATION
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        files: 20,
        fileSize: 50 * 1024 * 1024
    }
});

const FOLDER = 'file-share-app';

// HTML escaping
function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[ch]);
}

// Validate session ID
function validSession(id) {
    return isUUID(id);
}

// Generate a safe filename
function safeFilename(name) {
    return Buffer.from(name, 'utf8').toString('base64url');
}

// Upload one file to Cloudinary
function uploadToCloudinary(file, sessionId) {
    return new Promise((resolve, reject) => {

        const filename = safeFilename(
            path.basename(file.originalname)
        );

        const publicId =
            `${FOLDER}/${sessionId}/${uuidv4()}---${filename}`;

        cloudinary.uploader.upload_stream(
            {
                public_id: publicId,
                resource_type: 'auto',
                context: {
                    original_name: path.basename(file.originalname)
                }
            },
            (error, result) => {
                if (error) return reject(error);
                resolve(result);
            }
        ).end(file.buffer);

    });
}

// Get files for all Cloudinary resource types
async function getSessionFiles(sessionId) {

    const resourceTypes = ['image', 'video', 'raw'];

    const results = await Promise.all(
        resourceTypes.map(async type => {

            const result = await cloudinary.api.resources({
                type: 'upload',
                resource_type: type,
                prefix: `${FOLDER}/${sessionId}/`,
                max_results: 500
            });

            return result.resources.map(file => ({
                ...file,
                resource_type: type
            }));

        })
    );

    return results.flat();
}

// Get original filename
function getOriginalName(file) {

    if (file.context?.custom?.original_name) {
        return file.context.custom.original_name;
    }

    const encoded = file.public_id.split('---').pop();

    try {
        return Buffer.from(encoded, 'base64url').toString('utf8');
    } catch {
        return 'download';
    }
}

// HOME PAGE
app.get('/', (req, res) => {

    res.send(`<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>KOSPL File Sharing</title>

<style>
body {
    font-family: Arial;
    max-width: 700px;
    margin: 40px auto;
    padding: 20px;
    background: #f4f6f9;
}
.box {
    background: white;
    padding: 22px;
    margin-bottom: 20px;
    border-radius: 10px;
    box-shadow: 0 2px 8px #ddd;
}
input {
    width: 100%;
    margin: 12px 0;
    padding: 10px;
    box-sizing: border-box;
}
button {
    background: #075bb5;
    color: white;
    border: none;
    padding: 12px 18px;
    border-radius: 5px;
    cursor: pointer;
}
button:disabled { opacity: .6; }
#result { word-break: break-all; }
</style>
</head>

<body>

<h2>📁 KOSPL File Sharing Portal</h2>

<div class="box">
<h3>Option 1: Create New Share Link</h3>

<form id="newForm">
<input type="file" name="files" multiple required>
<button type="submit">Create Link & Upload Files</button>
</form>
</div>

<div class="box">
<h3>Option 2: Add Files to Existing Link</h3>

<form id="addForm">
<input type="url" id="existingLink"
placeholder="Paste existing share link" required>

<input type="file" name="files" multiple required>

<button type="submit" style="background:#218838">
Add Files to Existing Link
</button>
</form>
</div>

<div class="box" id="result"></div>

<script>

async function handleUpload(form, sessionId) {

    const result = document.getElementById('result');
    const button = form.querySelector('button');

    button.disabled = true;
    result.textContent = 'Uploading files. Please wait...';

    const formData = new FormData();

    // Session ID is sent with the request.
    formData.append('sessionId', sessionId);

    const input = form.querySelector('input[type=file]');

    for (const file of input.files) {
        formData.append('files', file);
    }

    try {

        const response = await fetch('/upload', {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Upload failed');
        }

        result.innerHTML = '';

        const heading = document.createElement('h3');
        heading.textContent = '✅ Upload Successful!';
        result.appendChild(heading);

        const link = document.createElement('a');
        link.href = data.shareUrl;
        link.textContent = data.shareUrl;
        link.target = '_blank';

        result.appendChild(document.createTextNode('Share this link:'));
        result.appendChild(document.createElement('br'));
        result.appendChild(link);

        form.reset();

    } catch (error) {

        result.textContent = 'Error: ' + error.message;

    } finally {

        button.disabled = false;

    }
}

document.getElementById('newForm').addEventListener(
    'submit',
    function(e) {
        e.preventDefault();
        handleUpload(this, crypto.randomUUID());
    }
);

document.getElementById('addForm').addEventListener(
    'submit',
    function(e) {
        e.preventDefault();

        try {
            const url = new URL(
                document.getElementById('existingLink').value
            );

            if (url.origin !== location.origin) {
                throw new Error('Please enter a valid share link.');
            }

            const parts = url.pathname.split('/').filter(Boolean);

            if (parts.length !== 2 || parts[0] !== 'share') {
                throw new Error('Invalid share link.');
            }

            handleUpload(this, parts[1]);

        } catch (error) {
            alert(error.message);
        }
    }
);

</script>
</body>
</html>`);
});

// UPLOAD NEW OR ADDITIONAL FILES
app.post('/upload', upload.array('files', 20), async (req, res) => {

    try {

        const sessionId = req.body.sessionId;

        if (!validSession(sessionId)) {
            return res.status(400).json({
                error: 'Invalid session ID'
            });
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                error: 'Please select files'
            });
        }

        const uploaded = [];

        for (const file of req.files) {
            const result = await uploadToCloudinary(file, sessionId);
            uploaded.push(result.public_id);
        }

        res.json({
            success: true,
            uploadedCount: uploaded.length,
            shareUrl: `${BASE_URL}/share/${sessionId}`
        });

    } catch (error) {

        console.error('Upload error:', error);

        res.status(500).json({
            error: 'File upload failed. Please try again.'
        });

    }
});

// RECEIVER SHARED PAGE
app.get('/share/:id', async (req, res) => {

    try {

        const sessionId = req.params.id;

        if (!validSession(sessionId)) {
            return res.status(400).send('Invalid share link');
        }

        const files = await getSessionFiles(sessionId);

        if (files.length === 0) {
            return res.status(404).send('No files found');
        }

        let html = `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Shared Files</title>

<style>
body {
    font-family: Arial;
    max-width: 800px;
    margin: 35px auto;
    padding: 15px;
}
.file {
    padding: 16px;
    border: 1px solid #ddd;
    margin-bottom: 12px;
    border-radius: 7px;
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: center;
    overflow-wrap: anywhere;
}
a {
    color: #075bb5;
    font-weight: bold;
}
.zip {
    display: inline-block;
    background: #218838;
    color: white;
    padding: 12px 20px;
    text-decoration: none;
    border-radius: 5px;
    margin-bottom: 20px;
}
</style>
</head>

<body>

<h2>📂 Shared Files (${files.length})</h2>

<a class="zip" href="/download-all/${sessionId}">
⬇ Download All as ZIP
</a>

`;

        for (const file of files) {

            const name = getOriginalName(file);

            const downloadUrl =
                `/download?id=${encodeURIComponent(file.public_id)}` +
                `&type=${encodeURIComponent(file.resource_type)}`;

            html += `
<div class="file">
    <span>📄 ${escapeHtml(name)}</span>
    <a href="${downloadUrl}">Download</a>
</div>
`;
        }

        html += `
<p style="color:gray;font-size:12px">
Refresh this page to see newly added files.
</p>
</body>
</html>`;

        res.send(html);

    } catch (error) {

        console.error('Share page error:', error);
        res.status(500).send('Unable to load shared files');

    }
});

// DOWNLOAD INDIVIDUAL FILE
app.get('/download', async (req, res) => {

    try {

        const publicId = req.query.id;
        const type = req.query.type;

        if (!publicId || !['image', 'video', 'raw'].includes(type)) {
            return res.status(400).send('Invalid download request');
        }

        if (!publicId.startsWith(`${FOLDER}/`)) {
            return res.status(400).send('Invalid file ID');
        }

        const result = await cloudinary.api.resource(publicId, {
            resource_type: type
        });

        const fileUrl = result.secure_url;
        const filename = getOriginalName(result);

        const response = await fetch(fileUrl);

        if (!response.ok) {
            throw new Error('Cloudinary download failed');
        }

        res.setHeader(
            'Content-Disposition',
            `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
        );

        res.setHeader(
            'Content-Type',
            response.headers.get('content-type') || 'application/octet-stream'
        );

        if (response.body) {
            Readable.fromWeb(response.body).pipe(res);
        } else {
            res.status(502).send('Download stream unavailable');
        }

    } catch (error) {

        console.error('Download error:', error);

        if (!res.headersSent) {
            res.status(500).send('Unable to download file');
        } else {
            res.destroy(error);
        }

    }
});

// DOWNLOAD ALL FILES AS ZIP
app.get('/download-all/:id', async (req, res) => {

    try {

        const sessionId = req.params.id;

        if (!validSession(sessionId)) {
            return res.status(400).send('Invalid share link');
        }

        const files = await getSessionFiles(sessionId);

        if (files.length === 0) {
            return res.status(404).send('No files found');
        }

        res.attachment(`${sessionId}.zip`);

        const archive = archiver('zip', {
            zlib: { level: 6 }
        });

        archive.on('error', error => {
            console.error('ZIP error:', error);
            if (!res.headersSent) res.status(500);
            res.destroy(error);
        });

        archive.pipe(res);

        for (const file of files) {

            const response = await fetch(file.secure_url);

            if (!response.ok) {
                throw new Error('Unable to retrieve file from Cloudinary');
            }

            const buffer = Buffer.from(await response.arrayBuffer());

            archive.append(buffer, {
                name: getOriginalName(file)
            });
        }

        await archive.finalize();

    } catch (error) {

        console.error('ZIP download error:', error);

        if (!res.headersSent) {
            res.status(500).send('Unable to create ZIP file');
        } else {
            res.destroy(error);
        }

    }
});

// HEALTH CHECK
app.get('/health', (req, res) => {
    res.json({ status: 'OK' });
});

// SERVER
app.listen(PORT, () => {
    console.log(`File sharing server running on port ${PORT}`);
});
