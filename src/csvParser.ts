import Papa from "papaparse";
import type { ParsedPhrase } from "./types";

type CsvRow = {
  english?: string;
  japanese?: string;
};

export async function parsePhraseCsv(file: File): Promise<ParsedPhrase[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<CsvRow>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (header) => header.trim(),
      complete: (results) => {
        if (results.errors.length > 0) {
          reject(new Error(`CSVの解析に失敗しました: ${results.errors[0].message}`));
          return;
        }

        const fields = results.meta.fields?.map((field) => field.trim()) ?? [];
        const requiredFields = ["english", "japanese"];
        const missingFields = requiredFields.filter((field) => !fields.includes(field));

        if (missingFields.length > 0) {
          reject(
            new Error(
              `CSVに必須カラムがありません。必要なカラム: ${requiredFields.join(", ")} / 不足: ${missingFields.join(", ")}`
            )
          );
          return;
        }

        const phrases = results.data
          .map((row) => ({
            english: row.english?.trim() ?? "",
            japanese: row.japanese?.trim() ?? ""
          }))
          .filter((row) => row.english !== "" || row.japanese !== "");

        if (phrases.length === 0) {
          reject(new Error("CSVに有効なフレーズが見つかりませんでした。"));
          return;
        }

        resolve(phrases);
      },
      error: (error) => reject(new Error(`CSV読み込みに失敗しました: ${error.message}`))
    });
  });
}
