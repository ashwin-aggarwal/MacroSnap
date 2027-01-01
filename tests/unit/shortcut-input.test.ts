import { describe, expect, it } from "vitest";
import { readShortcutInput, readShortcutToken } from "@/lib/shortcuts/parse";

// Only the signature matters here; image validation happens later.
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
const file = (data: Buffer | string) => new File([new Uint8Array(Buffer.from(data))], "upload");

const post = (body: BodyInit, headers?: Record<string, string>) => readShortcutInput(new Request("http://x/api/shortcut/log", { method: "POST", body, headers }));
const form = (entries: [string, string | File][]) => {
  const data = new FormData();
  for (const [k, v] of entries) data.append(k, v);
  return post(data);
};

describe("shortcut input", () => {
  it("reads a multipart photo under any name, with a note", async () => {
    const out = await form([["Resized Image", file(jpeg)], ["Note", "eggs"]]);
    expect(out.photos).toEqual([jpeg]);
    expect(out.note).toBe("eggs");
  });

  it("reads a base64 photo sent as a text field or in JSON", async () => {
    expect((await form([["photo", jpeg.toString("base64")]])).photos).toEqual([jpeg]);
    const json = await post(JSON.stringify({ photo: `data:image/jpeg;base64,${jpeg.toString("base64")}`, text: "toast" }), { "content-type": "application/json" });
    expect(json).toMatchObject({ photos: [jpeg], note: "toast" });
  });

  it("reads a raw image body however it is labelled", async () => {
    for (const type of ["image/jpeg", "application/octet-stream"]) {
      expect((await post(new Uint8Array(jpeg), { "content-type": type, "x-note": "lunch" }))).toMatchObject({ photos: [jpeg], note: "lunch" });
    }
  });

  it("reads plain text, URL-encoded notes and notes sent as files", async () => {
    expect((await post("soup", { "content-type": "text/plain" })).note).toBe("soup");
    expect((await post(new URLSearchParams({ note: "rice" }))).note).toBe("rice");
    expect(await form([["note", file("beans")]])).toMatchObject({ photos: [], note: "beans" });
  });

  it("describes what arrived without repeating values", async () => {
    const out = await form([["image", "IMG_0001"]]);
    expect(out.photos).toEqual([]);
    expect(out.received).toBe("multipart/form-data with image (text, 8 characters)");
    expect(out.received).not.toContain("IMG_0001");
  });
});

describe("readShortcutToken", () => {
  it("accepts the token with or without the word Bearer", () => {
    for (const h of ["Bearer msk_abc", "bearer  msk_abc ", "Bearer: msk_abc", "msk_abc"]) expect(readShortcutToken(h)).toBe("msk_abc");
    for (const h of [null, "", "Bearer", "Bearer "]) expect(readShortcutToken(h)).toBeNull();
  });
});
