# dsh-editor-opener
在 DeepSeek Harness 聊天中打开外部编辑器。当前版本支持 Windows 上的 Trae CN。

## 使用

1. 用 DSH 的「插件 → 添加插件」选择本仓库目录。
2. 将 Trae CN 切到 IDE 模式。当前适配器使用 `D:\Trae CN` 作为安装目录。
3. 左键点击聊天里带行号的 `.cs` 引用，或右键选择「在 Trae CN 中打开到此行」。

插件将引用所属的会话工作区和文件行号交给 Trae CN，适用于会话工作区内的 C# 文件。左键跳转失败时会打开侧栏预览。左键适配依赖当前 DSH 版本的侧栏方法和聊天标记。

## 本地测试

```sh
npm test
```
