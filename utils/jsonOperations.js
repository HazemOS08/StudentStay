const fs = require('fs/promises');
const path = require('path');

function getFilePath(filename) {
    return path.join(__dirname, '..', 'data', filename);
}

async function readData(filename) {
    try {
        const raw = await fs.readFile(getFilePath(filename), 'utf-8');
        return JSON.parse(raw);
    } catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
    }
}

async function writeData(filename, records) {
    await fs.writeFile(getFilePath(filename), JSON.stringify(records, null, 2), 'utf-8');
}

module.exports = { readData, writeData };