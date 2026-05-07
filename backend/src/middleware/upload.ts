import multer from "multer";
import type { RequestHandler } from "express";

export const DEFAULT_MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024;

type SingleFileUploadOptions = {
  fieldName: string;
  maxFileSizeBytes?: number;
};

export function uploadSingleFile(
  options: SingleFileUploadOptions,
): RequestHandler {
  const middleware = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: options.maxFileSizeBytes ?? DEFAULT_MAX_UPLOAD_SIZE_BYTES,
      files: 1,
    },
  }).single(options.fieldName);

  return (req, res, next) => {
    middleware(req, res, (error) => {
      if (!error) {
        next();
        return;
      }

      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          res.status(413).json({ error: "File exceeds the 25MB upload limit" });
          return;
        }

        res.status(400).json({ error: error.message });
        return;
      }

      next(error);
    });
  };
}
