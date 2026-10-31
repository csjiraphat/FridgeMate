const BUCKET_NAME = process.env.SUPABASE_BUCKET || "FridgeApp";

function romanizeAndSanitizeTitle(title: string): string {
  const mapping: Record<string, string> = {
    ก: "k",
    ข: "kh",
    "঱": "kh",
    ค: "kh",
    ฅ: "kh",
    ฆ: "kh",
    ง: "ng",
    จ: "ch",
    ฉ: "ch",
    ช: "ch",
    ซ: "s",
    ฌ: "ch",
    ญ: "y",
    ฎ: "d",
    ฏ: "t",
    ฐ: "th",
    ฑ: "th",
    ฒ: "th",
    ณ: "n",
    ด: "d",
    ต: "t",
    ถ: "th",
    ท: "th",
    ธ: "th",
    น: "n",
    บ: "b",
    ป: "p",
    ผ: "ph",
    ฝ: "f",
    พ: "ph",
    ฟ: "f",
    ภ: "ph",
    ม: "m",
    ย: "y",
    ร: "r",
    ล: "l",
    ว: "w",
    ศ: "s",
    ษ: "s",
    ส: "s",
    ห: "h",
    ฬ: "l",
    อ: "o",
    ฮ: "h",
    ะ: "a",
    า: "a",
    "ิ": "i",
    "ี": "i",
    "ึ": "ue",
    "ื": "ue",
    "ุ": "u",
    "ู": "u",
    เ: "e",
    แ: "ae",
    โ: "o",
    ใ: "ai",
    ไ: "ai",
    ำ: "am",
    "ั": "a",
    "็": "",
    "์": "",
    "่": "",
    "้": "",
    "๊": "",
    "๋": "",
    ฤ: "rue",
  };

  const romanized = title
    .split("")
    .map((char) => {
      if (mapping[char] !== undefined) {
        return mapping[char];
      }
      if (/[a-zA-Z0-9_-]/.test(char)) {
        return char;
      }
      if (/\s/.test(char)) {
        return "_";
      }
      return "";
    })
    .join("");

  const sanitized = romanized.replace(/_+/g, "_").replace(/^[_-]+|[_-]+$/g, "");

  return sanitized || "recipe";
}

export async function uploadToSupabase(
  fileBuffer: Buffer,
  mimeType: string,
  originalName: string,
  userId?: string,
  recipeTitle?: string,
): Promise<string> {
  const projectUrl = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!projectUrl || !secretKey) {
    throw new Error(
      "Supabase configuration is missing in backend environment variables",
    );
  }

  // Extract extension or fallback
  const ext = originalName.split(".").pop() || mimeType.split("/")[1] || "jpg";

  // Sanitize and Romanize recipe title to guarantee pure ASCII keys
  const cleanTitle = recipeTitle
    ? romanizeAndSanitizeTitle(recipeTitle)
    : "recipe";
  const shortId = userId ? userId.split("-")[0].substring(0, 10) : "anonymous";
  const userFolder = `user_${shortId}`;

  const cleanFileName = `recipes/${userFolder}/${cleanTitle}_${Date.now()}.${ext}`;

  // Supabase Storage REST endpoint for file upload
  const uploadUrl = `${projectUrl}/storage/v1/object/${BUCKET_NAME}/${cleanFileName}`;

  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      apikey: secretKey,
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": mimeType,
    },
    body: fileBuffer as any,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to upload to Supabase Storage: ${response.statusText} (${errorText})`,
    );
  }

  // Construct and return the public access URL
  return `${projectUrl}/storage/v1/object/public/${BUCKET_NAME}/${cleanFileName}`;
}

export async function deleteFromSupabase(imageUrl: string): Promise<void> {
  const projectUrl = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!projectUrl || !secretKey) {
    return; // Silent fail if not configured
  }

  const prefix = `${projectUrl}/storage/v1/object/public/${BUCKET_NAME}/`;
  if (!imageUrl.startsWith(prefix)) {
    return; // Not our Supabase image, ignore
  }

  // Extract key path
  const filePath = imageUrl.replace(prefix, "");
  const deleteUrl = `${projectUrl}/storage/v1/object/${BUCKET_NAME}/${filePath}`;

  try {
    const response = await fetch(deleteUrl, {
      method: "DELETE",
      headers: {
        apikey: secretKey,
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(
        `[Supabase Storage] Delete failed: ${response.statusText} (${errorText})`,
      );
    } else {
      console.log(`[Supabase Storage] Successfully deleted image: ${filePath}`);
    }
  } catch (err: any) {
    console.error(
      `[Supabase Storage] Error deleting image from storage:`,
      err.message,
    );
  }
}
