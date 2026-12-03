# 赋格的艺术 · 主题环与对称

巴赫《赋格的艺术》（BWV 1080）的交互音乐可视化。第一首赋格里，四个声部在各自奏起主题时从同一点进入圆环。其余作品用不同的几何关系展现模仿、倒影、音值伸缩与声部换位。[打开第一首的主题环](https://bach-bwv1080-theme-circle.l-yuyang.chatgpt.site/) · [进入作品目录](https://bach-bwv1080-theme-circle.l-yuyang.chatgpt.site/series/)

目录包括 Contrapunctus I–XIV 与四首卡农。十二、十三号的正形与倒影可以在同一播放位置切换。十四号播放至传世未完成谱的终点。点画面即可播放或暂停。演出中的回到曲首、跳到对位示例和镜像切换均有图形按钮。

## 本地预览

在仓库根目录运行以下命令，打开 `http://localhost:8000` 查看第一首，或打开 `http://localhost:8000/series/` 进入目录。

```sh
python3 -m http.server 8000 --directory dist
```

## 乐谱、标记和音频

乐谱采用 Breitkopf & Härtel 1885 年版。第一首的数字转录者为 Pierre-Luc Gauthier，其余为 Arnaud Gossart。Mutopia 将所用数字谱列为公版。音频由谱面数据合成，并与同一时间轴的动画同步。人工标记的是选定的主题与听辨片段。[第一首的 Mutopia 乐谱](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=693) · [各曲来源、版本与小节说明](dist/series/notes.md)

## 重新生成系列数据

安装 Python 3 后，在仓库根目录运行导入脚本，可从 Mutopia 重建音符 JSON。`--check` 会将下载后生成的结果与仓库中的文件比较。`--cache <目录>` 可复用已下载的原始 MIDI 和 ZIP 文件。

```sh
python3 scripts/import-symmetry-scores.py --check
python3 scripts/import-symmetry-scores.py
```

安装 NumPy 和 FFmpeg 后，运行以下命令可将系列音符合成为 MP3。脚本也接受单曲标识，如 `7`、`12b` 或 `ca`。

```sh
python3 scripts/render-series-audio.py
```
