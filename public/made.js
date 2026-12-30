// What the run_code tool made: its files go to the user's files, and the message gets a card for them. The page uses it, and so does
// the server when no page is open (src/alone.js). "drive" is how each of them reaches the user's files.
export async function keepMade(out, { have, folder, drive, msg }) {
  const made = [];
  for (const f of out.files) {
    const old = have.includes(f.name), text = old && !new Uint8Array(f.bytes.slice(0, 4000)).includes(0), path = old ? f.name : `${folder}/${f.name}`;
    const x = text ? await drive('write', { path, content: new TextDecoder().decode(f.bytes) }) : await drive('put', { path, bytes: f.bytes }); if (x.error) return `The code ran, but ${f.name} could not be saved: ${x.error}\nIt printed:\n${out.text}`; made.push(x.path);
  }
  if (made.length) { const top = made[0].split('/')[0], i = await drive('info', { folder: top }), l = msg.sent ||= [], card = { ...i, fmt: 'zip', own: true, ...(made.length === 1 ? { one: made[0], bytes: out.files[0].bytes.length } : {}) }, at = l.findIndex(s => s.folder === top && s.one === card.one); at < 0 ? l.push(card) : l[at] = card; }
  return `The code ran.${out.text ? `\nIt printed:\n${out.text}` : ' It printed nothing.'}${out.pictures.length ? '\nThe user can see the picture it made.' : ''}${made.length ? `\nSaved, and the user has a card for it: ${made.join(', ')}` : ''}`;
}

// What the model hears when make_file worked, and how often it did. Without the clear end, small models read "do it again" anew
// after each file and made the next one, over and over. A reply holds one file, so talk.js takes the tool away after it.
const READY = 'is ready, and the user can see it in the chat, open it and download it.', FIX = /correct this once/;
// seen: what the app found out about the file (check() in docs.js), and whether something in it has to be corrected.
export const ready = (name, seen = '') => `The ${name} ${READY}${seen && ' ' + seen} ${FIX.test(seen) ? 'After that, tell the user in one short sentence that it is ready.' : 'This was the file that the user asked for in their last message, so the task is done. Do not make it again. Tell the user in one short sentence that it is ready.'}`;
export function filesDone(messages) {
  const ids = new Set(messages.flatMap(m => m.tool_calls || []).filter(c => c.function.name === 'make_file').map(c => c.id)), l = messages.filter(m => m.role === 'tool' && ids.has(m.tool_call_id) && String(m.content).includes(READY));
  return l.length > 1 || l.length === 1 && !FIX.test(l[0].content); // one with mistakes may be corrected once
}
