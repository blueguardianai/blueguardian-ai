// Opens a photo, whatever it was saved as. iPhones and some Android phones save theirs as HEIC, which only Safari can
// open. For the other browsers a decoder does it: libheif, fetched only once such a photo comes, in a thread of its own.
const isHeic = async photo => /^ftyp(he|mi|ms)/.test(await photo.slice(4, 10).text());

export const openPhoto = photo => createImageBitmap(photo).catch(async e => {
  if (!await isHeic(photo)) throw e;
  const worker = new Worker('./heic-worker.js'); // a new one for every photo: what a big one takes is free again at once
  try {
    return createImageBitmap(await new Promise((done, no) => {
      worker.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : done(data));
      worker.onerror = () => no(new Error('the HEIC decoder did not load'));
      worker.postMessage(photo);
    }));
  } finally { worker.terminate(); }
});
