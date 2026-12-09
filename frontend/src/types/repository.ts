export interface RepositoryFile {
  name: string;
  path: string;
  extension: string;
  language: string;
  size_bytes: number;
  object_id: string;
}

export interface LanguageStat {
  language: string;
  file_count: number;
  percentage: number;
}

export interface RepositoryData {
  status: string;
  repository_id: string;

  repository: {
    name: string;
    owner: string;
    url: string;
    commit: string;
  };

  statistics: {
    total_files: number;
    total_directories: number;
    total_size_bytes: number;
    python_files: number;
    languages: LanguageStat[];
  };

  files: RepositoryFile[];
}

export interface FileContent {
  repository_id: string;
  path: string;
  language: string;
  size_bytes: number;
  content: string;
  line_count: number;
}
