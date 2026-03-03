import fs from "fs";
import path from "path";

const WEIGHTS_FILE = path.join(process.cwd(), "data", "weights.json");

export function loadWeights(): Record<string, { hitters: number; pitchers: number }> | null {
  try {
    if (fs.existsSync(WEIGHTS_FILE)) {
      return JSON.parse(fs.readFileSync(WEIGHTS_FILE, "utf-8"));
    }
  } catch (e) {
    // silent fail
  }
  return null;
}

export default function handler(req, res) {
  if (req.method === "POST") {
    fs.writeFileSync(WEIGHTS_FILE, JSON.stringify(req.body, null, 2));
    res.json({ success: "ok" });
  } else {
    res.status(405).json({ error: "Method not allowed" });
  }
}
