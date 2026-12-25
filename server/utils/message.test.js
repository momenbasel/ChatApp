const expect = require('expect');
const {generateMessage, generateLocationMessage} = require('./message');

describe('chat messages', () => {
  it('uses the text field read by the chat client', () => {
    const result = generateMessage('Guest 1', 'Hello');
    expect(typeof result.createdAt).toBe('number');
    expect(result).toMatchObject({from: 'Guest 1', text: 'Hello'});
  });

  it('links to the supplied coordinates with the sender identity', () => {
    const result = generateLocationMessage('Guest 2', 0, 0);
    expect(result).toMatchObject({from: 'Guest 2', url: 'https://www.google.com/maps?q=0,0'});
  });
});
