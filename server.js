const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const http = require('http'); // Required for Socket.IO
const socketIo = require('socket.io'); // Required for Socket.IO

const app = express();
const server = http.createServer(app); // Create HTTP server and wrap the Express app
const io = socketIo(server); // Initialize Socket.IO
require('dotenv').config(); // Load environment variables

// Gemini AI Setup
// Gemini AI Setup
// Gemini AI Setup
const { GoogleGenerativeAI } = require("@google/generative-ai");
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-exp" });

// Helper: Safe Gemini Call with Rate Limit Handling
async function safeGenerateContent(prompt) {
    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        return response.text();
    } catch (error) {
        if (error.status === 429 || (error.message && error.message.includes('429'))) {
            console.warn("Gemini Quota Exceeded (429)");
            throw new Error('QUOTA_EXCEEDED');
        }
        throw error;
    }
}

const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DB_PATH = path.join(__dirname, 'db.json');
const CHAT_HISTORY_PATH = path.join(__dirname, 'chat_history.json'); // Path for chat history

// Ensure the uploads directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR);
}

// Load chat history or initialize an empty array
let chatHistory = [];
if (fs.existsSync(CHAT_HISTORY_PATH)) {
    try {
        chatHistory = JSON.parse(fs.readFileSync(CHAT_HISTORY_PATH, 'utf8'));
    } catch (e) {
        console.error('Error loading chat history:', e);
    }
}

// Function to save chat history
const saveChatHistory = () => {
    fs.writeFile(CHAT_HISTORY_PATH, JSON.stringify(chatHistory, null, 2), (err) => {
        if (err) {
            console.error('Error saving chat history:', err);
        }
    });
};

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log('A user connected');

    // Send chat history to the newly connected client
    socket.emit('chat history', chatHistory);

    socket.on('chat message', async (msg) => {
        // msg structure expected: { text: "hola", user: "Diseño" }
        const user = msg.user || 'Anónimo';
        const text = msg.text || '';

        const messageWithTimestamp = {
            text: text,
            user: user,
            timestamp: new Date()
        };

        // STANDARD PUBLIC MESSAGE
        // 1. Save and broadcast User Message
        chatHistory.push(messageWithTimestamp);
        saveChatHistory();
        io.emit('chat message', messageWithTimestamp);
    });

    socket.on('disconnect', () => {
        console.log('User disconnected');
    });
});

// --- HELPER FUNCTIONS ---

// Auto-Archiving Logic (The Housekeeper)
// Configure Multer for file storage
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOAD_DIR);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        // Sanitizar: '#' y '?' rompen las URLs (/files/:filename y /download/:filename)
        // porque el navegador los trata como fragmento / query y el servidor nunca los recibe.
        const sanitize = (s) => s.replace(/[#?%&+\\/:*?"<>|]/g, '-').trim();
        const originalName = sanitize(path.parse(file.originalname).name);
        const extension = path.extname(file.originalname);
        cb(null, `${originalName}-${uniqueSuffix}${extension}`);
    }
});

const upload = multer({ storage: storage });

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'))); // Serve the frontend
app.use('/uploads', express.static(UPLOAD_DIR)); // Serve uploaded files
app.use('/alerta_mp3', express.static(path.join(__dirname, 'alerta_mp3'))); // Serve alert sound

// Route for file upload
app.post('/upload', upload.single('designFile'), (req, res) => {
    if (!req.file) {
        return res.status(400).send('No file uploaded.');
    }

    const newFile = {
        originalName: req.file.originalname,
        filename: req.file.filename,
        path: `/uploads/${req.file.filename}`,
        uploadTimestamp: new Date(),
        status: 'nuevo',
        priority: req.body.priority || 'normal',
        tags: req.body.tags ? JSON.parse(req.body.tags) : [],
        notes: req.body.notes || '',
        comments: [],
        archived: false,
        client: req.body.client || '',
        deadline: req.body.deadline || null,
        specs: {
            material: req.body.material || '',
            size: req.body.size || '',
            quantity: req.body.quantity || 1,
            finish: req.body.finish || ''
        }
    };

    // Read db.json, add new file record, and write back
    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }
        const db = JSON.parse(data);
        db.unshift(newFile); // Add to the beginning of the array
        fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), (err) => {
            if (err) {
                console.error('Error writing to database file:', err);
                return res.status(500).send('Error saving file metadata.');
            }
            console.log(`File uploaded and metadata saved: ${req.file.filename}`);

            // Notify all clients that a new file has been uploaded
            io.emit('file-uploaded', newFile);

            res.status(200).json(newFile);
        });
    });
});

// Route for listing files
app.get('/files', (req, res) => {
    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            // Si db.json no existe, devolver lista vacía en vez de 500
            // para que la interfaz no muestre "Error al cargar"
            if (err.code === 'ENOENT') {
                console.warn('db.json no existe, devolviendo lista vacía.');
                return res.status(200).json([]);
            }
            console.error('Error reading database file:', err);
            return res.status(500).json({ error: 'Unable to scan files.' });
        }
        try {
            const parsed = JSON.parse(data);
            // Garantizar que siempre se devuelve un array
            if (!Array.isArray(parsed)) {
                console.error('db.json no contiene un array válido.');
                return res.status(500).json({ error: 'Database corrupted: expected array.' });
            }
            res.status(200).json(parsed);
        } catch (parseErr) {
            console.error('Error parsing db.json:', parseErr.message);
            return res.status(500).json({ error: 'Database corrupted (JSON inválido). Restaura db.json desde backup.' });
        }
    });
});

// Health-check para diagnosticar desde el navegador: http://localhost:3000/api/health
app.get('/api/health', (req, res) => {
    let dbStatus = 'ok';
    let dbRecords = 0;
    try {
        if (!fs.existsSync(DB_PATH)) {
            dbStatus = 'missing';
        } else {
            const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
            dbRecords = Array.isArray(parsed) ? parsed.length : 0;
            if (!Array.isArray(parsed)) dbStatus = 'corrupted';
        }
    } catch (e) {
        dbStatus = 'corrupted: ' + e.message;
    }
    res.status(200).json({ status: 'ok', db: dbStatus, records: dbRecords, uptime: process.uptime() });
});

// Route for marking a file as downloaded and serving it
app.get('/download/:filename', (req, res) => {
    const filename = req.params.filename;
    const filePath = path.join(UPLOAD_DIR, filename);

    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }

        let db = JSON.parse(data);
        const fileIndex = db.findIndex(file => file.filename === filename);

        if (fileIndex === -1) {
            return res.status(404).send('File not found in database.');
        }

        // Mark as 'in production'
        db[fileIndex].status = 'en-produccion';

        fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), (err) => {
            if (err) {
                console.error('Error writing to database file:', err);
                // Don't block the download, just log the error
            }

            io.emit('refresh files'); // Notify clients of the status change

            // Proceed to download the file
            res.download(filePath, db[fileIndex].originalName, (err) => {
                if (err) {
                    console.error('Error during file download:', err);
                    if (!res.headersSent) {
                        res.status(500).send('Error downloading file.');
                    }
                }
            });
        });
    });
});

// Route for deleting a file
app.delete('/files/:filename', (req, res) => {
    const filename = req.params.filename;
    const filePath = path.join(UPLOAD_DIR, filename);

    // 1. Read the database
    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }

        let db = JSON.parse(data);
        const fileRecord = db.find(file => file.filename === filename);

        if (!fileRecord) {
            return res.status(404).send('File not found in database.');
        }

        // 2. Delete the physical file
        fs.unlink(filePath, (err) => {
            if (err) {
                // If file doesn't exist on disk, we can still proceed to remove it from DB
                if (err.code !== 'ENOENT') {
                    console.error('Error deleting file:', err);
                    return res.status(500).send('Error deleting file.');
                }
            }

            // 3. Filter out the deleted file from the database array
            const updatedDb = db.filter(file => file.filename !== filename);

            // 4. Write the updated database back to db.json
            fs.writeFile(DB_PATH, JSON.stringify(updatedDb, null, 2), (err) => {
                if (err) {
                    console.error('Error writing to database file:', err);
                    return res.status(500).send('Error updating database.');
                }
                io.emit('refresh files'); // Notify clients
                console.log(`File deleted and metadata updated: ${filename}`);
                res.status(200).json({ message: 'File deleted successfully!' });
            });
        });
    });
});

// Route for updating file status
app.patch('/files/:filename', (req, res) => {
    const filename = req.params.filename;
    const { status } = req.body; // Extract status from request body

    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }

        let db = JSON.parse(data);
        const fileIndex = db.findIndex(file => file.filename === filename);

        if (fileIndex === -1) {
            return res.status(404).send('File not found in database.');
        }

        // Update the status
        if (status) {
            db[fileIndex].status = status;
        }

        fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), (err) => {
            if (err) {
                console.error('Error writing to database file:', err);
                return res.status(500).send('Error updating database.');
            }
            io.emit('refresh files'); // Notify all clients to refresh their file lists
            res.status(200).json(db[fileIndex]);
        });
    });
});

// Route for adding a comment
app.post('/files/:filename/comments', (req, res) => {
    const filename = req.params.filename;
    const { comment } = req.body;

    if (!comment) {
        return res.status(400).send('Comment text is required.');
    }

    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }

        let db = JSON.parse(data);
        const fileIndex = db.findIndex(file => file.filename === filename);

        if (fileIndex === -1) {
            return res.status(404).send('File not found in database.');
        }

        const newComment = {
            text: comment,
            timestamp: new Date()
        };

        if (!db[fileIndex].comments) {
            db[fileIndex].comments = [];
        }
        db[fileIndex].comments.push(newComment);

        fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), (err) => {
            if (err) {
                console.error('Error writing to database file:', err);
                return res.status(500).send('Error updating database.');
            }
            io.emit('refresh files');
            res.status(200).json(newComment);
        });
    });
});

// Start the server
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
});
