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
