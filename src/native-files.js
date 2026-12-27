// A download does nothing inside the Android app, so files go to the share sheet: save, mail or open them there.
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

const base64 = (blob) => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result.split(",")[1]);
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
});
export async function share(name, blob) {
  const { uri } = await Filesystem.writeFile({ path: name, data: await base64(blob), directory: Directory.Cache });
  try { await Share.share({ title: name, files: [uri] }); } catch (error) { if (!/cancel/i.test(error?.message)) throw error; }
}
export const shareText = (text) => Share.share({ text });
