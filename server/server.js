const path = require('path');
const http = require('http');
const express = require('express');
const socketIO = require('socket.io');
const {generateMessage, generateLocationMessage} = require('./utils/message');

const app = express();
const server = http.createServer(app);
const io = socketIO(server);
const people = new Set();
let nextGuest = 1;

app.use(express.static(path.join(__dirname, '../public')));

io.on('connection', (socket) => {
  const name = `Guest ${nextGuest++}`;
  people.add(name);
  socket.emit('identity', name);
  io.emit('presence', Array.from(people));

  socket.on('createMessage', (message, acknowledge) => {
    const text = message && message.text;
    const valid = typeof text === 'string' && text.length <= 2000 && text.trim().length > 0;
    if (valid) {
      io.emit('newMessage', generateMessage(name, text.trim()));
    }
    if (typeof acknowledge === 'function') acknowledge(valid);
  });

  socket.on('createLocationMessage', (coords, acknowledge) => {
    const valid = Boolean(coords && Number.isFinite(coords.latitude) && Math.abs(coords.latitude) <= 90 &&
      Number.isFinite(coords.longitude) && Math.abs(coords.longitude) <= 180);
    if (valid) {
      io.emit('newLocationMessage', generateLocationMessage(name, coords.latitude, coords.longitude));
    }
    if (typeof acknowledge === 'function') acknowledge(valid);
  });

  socket.on('disconnect', () => {
    people.delete(name);
    io.emit('presence', Array.from(people));
  });
});

if (require.main === module) {
  server.listen(process.env.PORT || 3000);
}

module.exports = {server, io};
