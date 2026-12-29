// Saves a whole folder as real files on the computer, where the browser can do that (Chrome and Edge).
export const wantsPicker = 'showDirectoryPicker' in window;
export async function saveFolder(folder, drive, linkTo, say) {
  let root; try { root = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch { return; } // the user closed it
  try {
    const r = await drive('list', { folder, max: 6000 }); if (r.error) return say(r.error);
    const cut = folder.includes('/') ? folder.lastIndexOf('/') + 1 : 0, todo = [...r.list]; let n = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let f; (f = todo.shift());) {
        const names = f.path.slice(cut).split('/'), name = names.pop(); let dir = root; for (const d of names) dir = await dir.getDirectoryHandle(d, { create: true });
        const res = await fetch(linkTo(f.path, 'file')); if (!res.ok) throw 0;
        await res.body.pipeTo(await (await dir.getFileHandle(name, { create: true })).createWritable()); if (++n % 25 === 0) say(`Saved ${n} of ${r.list.length} files`);
      }
    }));
    say(`Saved ${n} files.`);
  } catch (e) { console.error(e); say('The folder could not be saved completely. Try again, or download the zip.'); }
}
