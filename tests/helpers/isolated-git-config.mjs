import { writeFile } from 'node:fs/promises'
import path from 'node:path'

export async function emptyGlobalGitConfig(root) {
  const file = path.join(root, 'gitconfig')
  // Git for Windows는 os.devNull 경로를 설정 파일로 열 수 없다.
  await writeFile(file, '', { flag: 'wx' })
  return file
}
