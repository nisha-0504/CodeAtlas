import {
  Folder,
  FileCode,
  ChevronRight
} from "lucide-react";

import type {
  RepositoryFile
} from "../types/repository";

interface TreeNode {
  name: string;
  path: string;
  children: TreeNode[];
  file?: RepositoryFile;
}

function buildTree(files: RepositoryFile[]) {
  const roots: TreeNode[] = [];

  for (const file of files) {
    const parts = file.path.split("/");
    let current = roots;

    parts.forEach((part, index) => {
      const path = parts
        .slice(0, index + 1)
        .join("/");

      let node = current.find(
        item => item.path === path
      );

      if (!node) {
        node = {
          name: part,
          path,
          children: []
        };

        current.push(node);
      }

      if (index === parts.length - 1) {
        node.file = file;
      }

      current = node.children;
    });
  }

  return roots;
}

interface Props {
  files: RepositoryFile[];
  selected: string;
  onSelect: (path: string) => void;
  searching?: boolean;
}

export default function FileTree({
  files,
  selected,
  onSelect,
  searching = false
}: Props) {

  function renderNodes(
    nodes: TreeNode[],
    depth = 0
  ) {
    const sorted = [...nodes].sort(
      (a, b) =>
        Number(Boolean(a.file)) -
        Number(Boolean(b.file)) ||
        a.name.localeCompare(b.name)
    );

    return sorted.map(node => {
      if (node.file) {
        return (
          <button
            key={node.path}
            className={
              selected === node.path
                ? "tree-file selected"
                : "tree-file"
            }
            onClick={() => onSelect(node.path)}
            title={node.path}
          >
            <FileCode size={15} />
            <span>{node.name}</span>
          </button>
        );
      }

      return (
        <details
          key={node.path}
          open={searching || depth === 0}
        >
          <summary className="tree-folder">
            <ChevronRight
              size={13}
              className="chevron"
            />
            <Folder size={16} />
            <span>{node.name}</span>
          </summary>

          <div className="tree-children">
            {renderNodes(
              node.children,
              depth + 1
            )}
          </div>
        </details>
      );
    });
  }

  return (
    <div className="file-tree">
      {files.length
        ? renderNodes(buildTree(files))
        : <p>No matching files.</p>}
    </div>
  );
}
