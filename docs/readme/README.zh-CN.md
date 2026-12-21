<p align="center"><img src="../../ui/public/westplay.png" width="112" alt="WestPlay Plus"></p>

<h1 align="center">WestPlay Plus</h1>

<!-- languages:start -->

<p align="center">
  <a href="../../README.md">English</a> · <b>简体中文</b> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.fr-CA.md">Français (Canada)</a> · <a href="README.es.md">Español</a> · <a href="README.es-419.md">Español (Latinoamérica)</a> · <a href="README.it.md">Italiano</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.pt-PT.md">Português (Portugal)</a> · <a href="README.ru.md">Русский</a> · <a href="README.pl.md">Polski</a> · <a href="README.nl.md">Nederlands</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.uk.md">Українська</a> · <a href="README.cs.md">Čeština</a> · <a href="README.sk.md">Slovenčina</a> · <a href="README.hu.md">Magyar</a> · <a href="README.ro.md">Română</a> · <a href="README.bg.md">Български</a> · <a href="README.hr.md">Hrvatski</a> · <a href="README.sr-Latn.md">Srpski (latinica)</a> · <a href="README.sr-Cyrl.md">Српски (ћирилица)</a> · <a href="README.sl.md">Slovenščina</a> · <a href="README.mk.md">Македонски</a> · <a href="README.el.md">Ελληνικά</a> · <a href="README.sv.md">Svenska</a> · <a href="README.da.md">Dansk</a> · <a href="README.no.md">Norsk</a> · <a href="README.fi.md">Suomi</a> · <a href="README.et.md">Eesti</a> · <a href="README.lt.md">Lietuvių</a> · <a href="README.lv.md">Latviešu</a> · <a href="README.ca.md">Català</a> · <a href="README.gl.md">Galego</a> · <a href="README.vi.md">Tiếng Việt</a>
</p>
<!-- languages:end -->

<!-- english-only:start -->

<p align="center"><sub>西里西亚语、巴斯克语、格鲁吉亚语在软件里都支持，但暂时没有 README：这三种语言的译文还没人校对过。仓库首页的英文版内容是全的。</sub></p>
<!-- english-only:end -->

<p align="center">
  <b>给《欧洲卡车模拟 2》和《美国卡车模拟》的卡车，装一块 CarPlay 风格的车机屏。</b><br>
  你的地图、你的音乐、你的 YouTube，都在卡车自己的仪表屏上。
  <br>
  <a href="https://github.com/enes-less/WestPlay">WestPlay</a> 的修改版分支，进行一些优化和功能添加。
</p>

<p align="center">
  <a href="https://github.com/HandsomeTurtle0307/WestPlay-Plus/releases/latest"><img alt="Download for Windows" src="https://img.shields.io/badge/download-for%20Windows-409c42?style=for-the-badge"></a>
  <img alt="Windows 10 and 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-2b2b2b?style=for-the-badge">
  <img alt="Euro Truck Simulator 2 1.62" src="https://img.shields.io/badge/ETS2-1.62-2b2b2b?style=for-the-badge">
  <img alt="American Truck Simulator 1.62" src="https://img.shields.io/badge/ATS-1.62-2b2b2b?style=for-the-badge">
  <a href="../../LICENSE"><img alt="Licence: GPL-3.0-or-later" src="https://img.shields.io/badge/licence-GPL--3.0-2b2b2b?style=for-the-badge"></a>
</p>

## 功能

**地图来自你自己的游戏。** 直接从游戏本体的地图画出来，支持地图模组（ProMods 之类），有路线和逐个路口的提示，搜到的地方还能直接加进游戏自带的 GPS。

**为开车准备的仪表盘。** 地图旁边就是正在放的东西、要去的地方，还有路上的天气，全在一块屏上。

**你的音乐。** Apple Music、Spotify 和 YouTube Music，都有正在播放界面和歌词。歌曲的 MV 能直接在正在播放里放；YouTube 那边支持频道、播放列表、字幕和清晰度。播放器应用则负责放你塞进游戏自带音乐文件夹里的歌。

**明暗两种主题，也能改成你自己的样子。** 天黑下来，或者你打开大灯，它会像车上的光线传感器一样自己变暗。壁纸和应用图标都能换。

**PC 上的配套程序**负责把这一切摆好：找到你的游戏（ETS2、ATS，或者两个都有），挨个装上 WestPlay Plus，把地图生成出来，然后就安静待在一边，不再烦你。

## 工作原理

```mermaid
flowchart LR
  game["《欧洲卡车模拟 2》<br/>或《美国卡车模拟》"] -- "卡车和它的路线" --> plugin["WestPlay Plus 的插件<br/>（在游戏内）"]
  plugin <--> app["WestPlay Plus<br/>（在你的 PC 上）"]
  app -- "画面，绘制在 WestPlay Plus 自带的浏览器里" --> plugin
  plugin -- "把它画到" --> screen["卡车自己的屏幕"]
```

WestPlay Plus 在自己的浏览器里画出画面（就在你的 PC 上），插件再一帧一帧投到游戏里卡车的屏幕上。卡车自己的屏幕和信息栏还是卡车说了算：WestPlay Plus 只是顶掉 GPS 的位置；信息栏留不留，由“车辆信息栏”（Vehicle Bar）那个设置决定。

## 卡车

WestPlay Plus 有两种出现方式：出现在卡车自己的屏幕上，或者出现在 WestPlay Plus 平板上。

**1.出现在卡车自己的屏幕上。** 现实里本来就带 CarPlay 的车型，WestPlay Plus 直接顶掉 GPS，顺着屏幕的形状铺在仪表屏上。不用买、不用装，上车就在那儿。以下是《欧洲卡车模拟 2》：

- **DAF** XF 与 XG/XG+ 2021、XF Electric 与 XD（以及 Jasper 的 DAF 2021）
- **Scania** S 与 R，配 7 英寸屏或 Smart Dash，以及 S BEV
- **Iveco** S-Way
- **Renault** T（2024）
- **Volvo** FH（2021 与 2024）
- **客车 DLC：** Scania Touring 与 MAN Lion's Coach（2024）
- **Oyuncuyusbis 的客车：** Mercedes-Benz Travego 16 SHD、MAN Lion's Coach 与 Setra S 531 DT，画面在它们自己的仪表屏上
- **Setra S 516 HD/2**（Oyuncuyusbis 的）：走客车自己的 GPS 屏，也就是它的“Gps”部件。这个得你自己去卡车商店装上

**2.出现在 WestPlay Plus 平板上。** 在支持列表以外的所有卡车，不管是游戏自带的还是模组车，都用平板来显示WestPlay Plus。平板在卡车商店里安装，在配件里的悬挂物品里，或者仪表台套装里。卡车自己的屏幕继续放原车屏幕。

**在《美国卡车模拟2》里**，目前所有卡车都是靠平板来用WestPlay Plus。现实中有 CarPlay 对应车型的，之后也会让 WestPlay Plus 出现在它们自己的屏幕上。

|            | 卡车自己的屏幕         | WestPlay Plus 平板                  |
| ---------- | ---------------------- | ----------------------------------- |
| 卡车       | 上面那些 ETS2 卡车     | 其他所有卡车，以及目前所有 ATS 卡车 |
| 怎么得到   | 什么都不用做，本来就在 | 在卡车商店里安装                    |
| 游戏的导航 | 被 WestPlay Plus 取代  | 留在卡车的屏幕上                    |

### 声音

下面这些《欧洲卡车模拟 2》的卡车，音乐是从车内真实位置的喇叭出来的，每个喇叭都在驾驶室里它该在的地方响。其他卡车，以及目前《美国卡车模拟》的卡车，都是普通立体声。

- **Scania S 与 R（2016）、S BEV** — 车门低音、A 柱高音、车顶低音
- **Scania R（2009）、Streamline** — 车门低音、A 柱高音
- **DAF XF（105）** — A 柱高音；Super Space Cab 车型在头顶置物架上有两对，其他车型一个头顶单元
- **DAF XF Euro 6** — 车门低音、A 柱高音；Super Space Cab 车型在头顶置物架上有两对，其他车型一个头顶单元
- **DAF XF、XG、XG+（2021）、XF Electric 与 XD** — 车门低音、A 柱高音、头顶一对、一个中置单元
- **MAN TGX** — 车门低音；XXL 车型在两侧内壁高处还各有两只小单元
- **MAN TGX Euro 6** — 车门低音；XL 车型在每个车顶角落还有一只小单元
- **MAN TGX（2020）** — 每扇门一个低音加一个中音，A 柱高音
- **Mercedes-Benz Actros（2014）** — 车门低音、头顶一对、A 柱高音
- **Mercedes-Benz Actros（2009）** — 车门低音、头顶置物架前角一对
- **Volvo FH（2021、2024）、FH16（2012）** — 车门低音、后墙低音
- **Volvo FH16（2009）** — 每扇门一个单元
- **Iveco Stralis** — 头顶控制台两端各一个单元；高顶车型在副驾驶一侧还有一个小的
- **Iveco Hi-Way** — 头顶控制台两端各一个单元，两侧高处各一个
- **Iveco S-Way** — 每扇门一个低音加一个高音
- **Renault Magnum** — 每个车顶角落一个单元，头顶控制台上有高音
- **Renault Premium** — 车顶两侧各一个单元，低顶车型位置更低
- **Renault T** — A 柱高音、后墙一对；2024 款内饰有车门低音
- **Renault E-Tech T** — 车门低音、A 柱高音、后墙一对
- **JuseeTV 的 Scania PGR** — 你安装的部件自带的喇叭：车门、A 柱、顶部控制台、后墙

## 安装

1. 从[最新版本](https://github.com/HandsomeTurtle0307/WestPlay-Plus/releases/latest)下载安装程序并运行。
2. 配套程序会打开，带你走完剩下的：找到你的游戏（ETS2、ATS 或两个都有），给每个游戏装上 WestPlay Plus 的插件和屏幕模组，再把地图生成出来。
3. 启动游戏，坐上卡车。

**更新：** 本分支不会自动更新。想知道有没有新版本，去[发布页面](https://github.com/HandsomeTurtle0307/WestPlay-Plus/releases)看。配套程序的“关于”页面里也有这个链接。

**系统要求：** Windows 10 或 11（64 位）；《欧洲卡车模拟 2》1.62（1.61 也行），或《美国卡车模拟》1.62（别的版本多半也能跑，碰到没测过的版本，配套程序会提醒你）；以及 Microsoft Edge WebView2（Windows 11 自带，缺了安装程序会补上）。

## 隐私

WestPlay Plus 没有服务器、没有自己的账号，也没有任何统计。它不收集、也不发送任何关于你的信息。

- 登录是在 Apple Music、Spotify 和 YouTube 自己的页面上完成的，用的是 WestPlay Plus 在 PC 上单独的一套浏览器配置，跟你平时用浏览器一样。WestPlay Plus 本身不保存任何账号信息。
- 地图由你的游戏在你的 PC 上生成，也一直留在那儿。
- WestPlay Plus 只跟你正在用的服务通信；只有当你打开它的发布页面时，才会连 GitHub。

## 反馈

有问题、有想法，或者想提建议，去 [GitHub](https://github.com/HandsomeTurtle0307/WestPlay-Plus/issues) 开个 issue 就行。

## 从源码构建

你需要 Windows 上的 [Rust](https://rustup.rs)（stable）和 [Node.js](https://nodejs.org) 24。

```sh
npm install      # 配套程序和界面的依赖包
npm run dev      # 启动 WestPlay Plus，界面热加载
```

`cargo test --workspace` 与 `npm test --prefix ui` 用来跑测试。游戏插件用 `cargo build --release -p westplay-plugin` 构建。

## 许可

WestPlay Plus 是自由软件：你可以依据 GNU 通用公共许可证第 3 版（或你选择的更高版本）的条款重新分发和修改它。详见 [LICENSE](../../LICENSE)。

版权所有 © 2026 HandsomeTurtle0307。WestPlay Plus 用到的第三方库各自保留自己的许可证：清单见 [THIRD_PARTY_LICENSES.md](../../THIRD_PARTY_LICENSES.md)，版权声明见 [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md)。

## 项目来源

WestPlay Plus 是 [WestPlay](https://github.com/enes-less/WestPlay) 的修改版分支（fork）。

本项目的绝大部分设计、代码与素材来自原项目 **WestPlay**（作者 [enes-less](https://github.com/enes-less/WestPlay)），
这是一个极其优秀的欧卡 2 / 美卡车内中控屏模组。本分支只是在它之上做了一些优化和功能添加，并对原作者表示由衷感谢。

<!-- translated:start -->

<sub>各个语言的 README 由英语版翻译而来。因为作者水平有限（肯定不能全会 43 种语言😭😭），翻译出的 README 可能有不完备的情况，请大家见谅~ 如果你是某种语言的用户，并且发现翻译得不完善，欢迎指正~</sub>

<!-- translated:end -->

<sub>WestPlay Plus 是一个独立项目，跟 Apple、SCS Software、Spotify、Google 以及各家卡车制造商都没有隶属关系，也没有得到它们的背书。CarPlay、Apple Music、Spotify、YouTube、YouTube Music 以及各卡车厂商的名称和标志，都是各自所有者的商标，这里只是用来说明 WestPlay Plus 兼容哪些东西。</sub>
