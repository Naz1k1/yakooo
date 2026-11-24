# Yakooo 桌面端

Java 21 和 JavaFX 21 构建的原生任务客户端。任务通过 Spring Boot API 写入 MySQL。

## 本机启动

先在 `backend` 目录启动后端。按本机实际配置准备数据库连接，以下命令使用本机 `yakooo` 环境文件。

```sh
source ~/.config/yakooo/backend.env
mvn spring-boot:run
```

在另一个终端进入 `desktop` 目录并打开应用。

```sh
mvn javafx:run
```

客户端默认连接 `http://127.0.0.1:8080`。SSH 隧道监听其他本地端口时，通过 `YAKOOO_BACKEND_URL` 指定地址。

```sh
YAKOOO_BACKEND_URL=http://127.0.0.1:18080 mvn javafx:run
```

## 使用

- 左侧导航可切换「我的一天」「重要」「计划」和各个清单。「清单」旁的加号用于创建清单。
- 「我的一天」打开「建议」后可以把昨天未完成的任务加入今天。任务保留在原清单。
- 「计划」按逾期、今天、明天、本周和以后分组。任务行的日历按钮可快速设置到期日。没有到期日的任务按提醒日期归组。
- 在输入框输入标题后按回车创建任务。在「我的一天」或「重要」创建时会应用当前视图对应的状态。在「计划」创建时可以设置到期日。
- 选中任务可查看详情，编辑标题、备注、到期日和归属清单。任务行提供完成和标星操作，详情区提供「我的一天」和删除操作。

日期分组使用 `TASK_ZONE_ID`，默认 `Asia/Shanghai`。后端使用自定义时区时，客户端也设置相同值。

构建命令为 `mvn clean verify`。

## macOS 安装包

在 macOS 上使用带 `jpackage` 的 JDK 21，从 `desktop` 目录运行：

```sh
./package-macos.sh
```

脚本会在 `target/macos.*` 下生成 `Yakooo.app` 和 `.dmg`，并将项目 Logo 加入应用图标。打开 `.dmg` 后可把 `Yakooo.app` 拖到「应用程序」，也可直接双击生成的 `.app`。它自带 Java 运行时，默认连接 `http://127.0.0.1:8080` 的 Spring Boot 服务。
