import type {
  RepositoryData,
  FileContent
} from "../types/repository";

const API_URL =
  import.meta.env.VITE_API_URL ||
  "http://127.0.0.1:8000";

async function request<T>(
  path: string,
  options?: RequestInit
): Promise<T> {

  const response = await fetch(
    `${API_URL}${path}`,
    options
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Request failed"
    );
  }

  return data as T;
}

export function importRepository(
  url: string
): Promise<RepositoryData> {

  return request<RepositoryData>(
    "/api/repositories/import",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ url })
    }
  );
}

export function getFileContent(
  repositoryId: string,
  path: string
): Promise<FileContent> {

  const query = new URLSearchParams({ path });

  return request<FileContent>(
    `/api/repositories/${repositoryId}/file?${query}`
  );
}


export function getRepositoryAnalysis(
  repositoryId: string,
  signal?: AbortSignal
): Promise<
  import("../types/analysis").RepositoryAnalysis
> {
  return request(
    `/api/repositories/${repositoryId}/analysis`,
    { signal }
  );
}


export function getKnowledgeGraph(
  repositoryId: string,
  signal?: AbortSignal
): Promise<
  import("../types/graph").KnowledgeGraph
> {
  return request(
    `/api/repositories/${repositoryId}/graph`,
    { signal }
  );
}
