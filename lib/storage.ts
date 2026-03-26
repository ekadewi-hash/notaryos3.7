import { Storage } from "@google-cloud/storage";
import { randomUUID } from "crypto";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

const storageClient = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
} as any);

function getPrivateObjectDir(): string {
  const dir = process.env.PRIVATE_OBJECT_DIR;
  if (!dir) throw new Error("PRIVATE_OBJECT_DIR env var is not set");
  return dir;
}

function parseObjectPath(path: string): { bucketName: string; objectName: string } {
  if (!path.startsWith("/")) path = `/${path}`;
  const parts = path.split("/");
  return { bucketName: parts[1], objectName: parts.slice(2).join("/") };
}

export function normalizeObjectPath(rawUrl: string): string {
  if (!rawUrl.startsWith("https://storage.googleapis.com/")) return rawUrl;
  const url = new URL(rawUrl);
  const rawPath = url.pathname;
  let dir = getPrivateObjectDir();
  if (!dir.endsWith("/")) dir = `${dir}/`;
  if (!rawPath.startsWith(dir)) return rawPath;
  return `/objects/${rawPath.slice(dir.length)}`;
}

export async function getPresignedUploadUrl(): Promise<{ uploadURL: string; objectPath: string }> {
  const dir = getPrivateObjectDir();
  const objectId = randomUUID();
  const fullPath = `${dir}/uploads/${objectId}`;
  const { bucketName, objectName } = parseObjectPath(fullPath);

  const request = {
    bucket_name: bucketName,
    object_name: objectName,
    method: "PUT",
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  };

  const response = await fetch(`${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    throw new Error(`Failed to get presigned URL: ${response.status}`);
  }

  const { signed_url } = await response.json();
  const objectPath = normalizeObjectPath(signed_url);
  return { uploadURL: signed_url, objectPath };
}

export async function getPresignedDownloadUrl(objectPath: string): Promise<string> {
  if (!objectPath.startsWith("/objects/")) throw new Error("Invalid object path");

  let dir = getPrivateObjectDir();
  if (!dir.endsWith("/")) dir = `${dir}/`;

  const entityId = objectPath.slice("/objects/".length);
  const fullPath = `${dir}${entityId}`;
  const { bucketName, objectName } = parseObjectPath(fullPath);

  const request = {
    bucket_name: bucketName,
    object_name: objectName,
    method: "GET",
    expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  };

  const response = await fetch(`${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  if (!response.ok) throw new Error(`Failed to sign download URL: ${response.status}`);
  const { signed_url } = await response.json();
  return signed_url;
}

export async function deleteObject(objectPath: string): Promise<void> {
  if (!objectPath.startsWith("/objects/")) throw new Error("Invalid object path");

  let dir = getPrivateObjectDir();
  if (!dir.endsWith("/")) dir = `${dir}/`;

  const entityId = objectPath.slice("/objects/".length);
  const fullPath = `${dir}${entityId}`;
  const { bucketName, objectName } = parseObjectPath(fullPath);

  const bucket = storageClient.bucket(bucketName);
  const file = bucket.file(objectName);
  const [exists] = await file.exists();
  if (exists) await file.delete();
}
