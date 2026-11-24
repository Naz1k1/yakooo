package com.yakooo.desktop;

import java.io.IOException;
import java.nio.file.Path;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BiConsumer;
import java.util.function.Consumer;

import javafx.application.Application;
import javafx.application.Platform;
import javafx.beans.property.BooleanProperty;
import javafx.beans.property.SimpleBooleanProperty;
import javafx.collections.FXCollections;
import javafx.css.PseudoClass;
import javafx.event.ActionEvent;
import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.geometry.Side;
import javafx.scene.Group;
import javafx.scene.Node;
import javafx.scene.Scene;
import javafx.scene.control.Alert;
import javafx.scene.control.Button;
import javafx.scene.control.ButtonBar;
import javafx.scene.control.ButtonType;
import javafx.scene.control.ComboBox;
import javafx.scene.control.ContentDisplay;
import javafx.scene.control.ContextMenu;
import javafx.scene.control.DatePicker;
import javafx.scene.control.Dialog;
import javafx.scene.control.Label;
import javafx.scene.control.ListCell;
import javafx.scene.control.ListView;
import javafx.scene.control.MenuItem;
import javafx.scene.control.ProgressBar;
import javafx.scene.control.ScrollPane;
import javafx.scene.control.SeparatorMenuItem;
import javafx.scene.control.TextArea;
import javafx.scene.control.TextField;
import javafx.scene.control.ToggleButton;
import javafx.scene.control.Tooltip;
import javafx.scene.image.Image;
import javafx.scene.image.ImageView;
import javafx.scene.layout.BorderPane;
import javafx.scene.layout.HBox;
import javafx.scene.layout.Pane;
import javafx.scene.layout.Priority;
import javafx.scene.layout.Region;
import javafx.scene.layout.StackPane;
import javafx.scene.layout.VBox;
import javafx.scene.shape.Circle;
import javafx.scene.shape.Line;
import javafx.scene.shape.Polygon;
import javafx.scene.shape.Polyline;
import javafx.scene.shape.Rectangle;
import javafx.stage.Stage;
import javafx.util.StringConverter;

public final class PlannerApplication extends Application {

    private static final View MY_DAY = new View("my-day", "我的一天", NavIcon.SUN, null);
    private static final View IMPORTANT = new View("important", "重要", NavIcon.STAR, null);
    private static final View PLANNED = new View("planned", "计划", NavIcon.CALENDAR, null);
    private static final PseudoClass CURRENT = PseudoClass.getPseudoClass("current");
    private static final PseudoClass DONE = PseudoClass.getPseudoClass("done");
    private static final PseudoClass OFFLINE = PseudoClass.getPseudoClass("offline");
    private static final PseudoClass PENDING = PseudoClass.getPseudoClass("pending");
    private static final DateTimeFormatter HEADER_DATE = DateTimeFormatter.ofPattern("M 月 d 日 · EEEE", Locale.SIMPLIFIED_CHINESE);
    private static final DateTimeFormatter DUE_DATE = DateTimeFormatter.ofPattern("uuuu.MM.dd");
    private static final DateTimeFormatter REMINDER_TIME = DateTimeFormatter.ofPattern("uuuu.MM.dd HH:mm");
    private static final String DEFAULT_BACKEND = "http://127.0.0.1:8080";
    private static final System.Logger LOG = System.getLogger(PlannerApplication.class.getName());

    private enum NavIcon {
        SUN, STAR, CALENDAR, INBOX, LIST
    }

    private record View(String key, String title, NavIcon icon, Long listId) {
        static View list(PlannerApi.TaskList list) {
            return new View("list-" + list.id(), list.name(), list.isDefault() ? NavIcon.INBOX : NavIcon.LIST, list.id());
        }

        String filter() {
            return listId == null ? "view=" + key : "listId=" + listId;
        }
    }

    private record Snapshot(View view, List<PlannerApi.TaskList> lists, List<PlannerApi.Task> tasks,
                            List<PlannerApi.Task> suggestions) {
    }

    private final ExecutorService worker = Executors.newSingleThreadExecutor(Thread.ofVirtual().name("planner-local").factory());
    private final BooleanProperty writesBlocked = new SimpleBooleanProperty(true);
    private final ListView<PlannerApi.Task> taskRows = new ListView<>();
    private final VBox listLinks = new VBox(3);
    private final VBox details = new VBox(15);
    private final BorderPane content = new BorderPane();
    private final Label heading = label("", "view-title");
    private final Label date = label("", "view-date");
    private final Label doneCount = label("", "progress-caption");
    private final Label connection = label("正在读取本地数据", "connection-status");
    private final Label syncAddress = label("", "connection-address");
    private final Label syncDetail = label("", "connection-detail");
    private final Label emptyTitle = label("正在读取任务…", "empty-title");
    private final Label emptyHint = label("", "muted");
    private final Label errorText = label("", "error-text");
    private final ProgressBar progress = new ProgressBar(0);
    private final TextField quickTitle = new TextField();
    private final DatePicker quickDue = datePicker(null);
    private final HBox error = new HBox(12);
    private final VBox smartLinks = new VBox(3);
    private final Button suggestionsToggle = button("建议", "suggestions-button", this::toggleSuggestions);
    private final HBox suggestionsAction = new HBox(suggestionsToggle);
    private final ZoneId zone = ZoneId.of(System.getenv().getOrDefault("TASK_ZONE_ID", "Asia/Shanghai"));

    private Stage stage;
    private LocalPlanner store;
    private PlannerSync sync;
    private String backendAddress;
    private PlannerSync.Status networkStatus;
    private String stylesheet;
    private List<PlannerApi.TaskList> lists = List.of();
    private List<PlannerApi.Task> suggestions = List.of();
    private View view = MY_DAY;
    private LocalDate displayedDay = today();
    private boolean suggestionsOpen;
    private long loadGeneration;
    private long selectAfterLoad;
    private boolean loading;
    private boolean mutating;
    private boolean localReady;
    private boolean closing;

    @Override
    public void start(Stage primaryStage) {
        stage = primaryStage;
        try {
            store = new LocalPlanner(localDatabase(), zone);
            String savedAddress = store.backendUrl();
            String configured = savedAddress == null ? System.getenv("YAKOOO_BACKEND_URL") : savedAddress;
            backendAddress = initialAddress(configured);
            networkStatus = new PlannerSync.Status(PlannerSync.State.WAITING, store.pendingCount(), "连接后自动同步。");
        } catch (SQLException | IOException failure) {
            LOG.log(System.Logger.Level.DEBUG, "Local database could not be opened", failure);
            Alert notice = new Alert(Alert.AlertType.ERROR, "无法打开本地任务库。请确认该目录可写，且 Yakooo 只打开了一次。");
            notice.setTitle("Yakooo");
            notice.setHeaderText(null);
            notice.showAndWait();
            Platform.exit();
            return;
        }
        sync = new PlannerSync(store, backendAddress, (status, changed) ->
                Platform.runLater(() -> syncUpdated(status, changed)));
        stylesheet = Objects.requireNonNull(getClass().getResource("planner.css")).toExternalForm();
        Image logo = new Image(Objects.requireNonNull(getClass().getResource("yakooo-logo.png")).toExternalForm());

        BorderPane frame = new BorderPane(content);
        frame.getStyleClass().add("planner");
        frame.setLeft(buildNavigation(logo));
        buildWorkspace();
        renderNavigation();
        renderHeading();
        Scene scene = new Scene(frame, 1190, 760);
        scene.getStylesheets().add(stylesheet);
        stage.setTitle("Yakooo · 任务规划");
        stage.getIcons().add(logo);
        stage.setMinWidth(900);
        stage.setMinHeight(630);
        stage.setScene(scene);
        stage.show();
        Platform.runLater(() -> MacTitleBar.matchBackground(stage, frame));
        refresh();
        sync.start();
    }

    private static Path localDatabase() {
        String override = System.getenv("YAKOOO_DATA_DIR");
        if (override != null && !override.isBlank()) {
            return Path.of(override).resolve("yakooo.sqlite3");
        }
        Path home = Path.of(System.getProperty("user.home"));
        Path data = System.getProperty("os.name", "").startsWith("Mac")
                ? home.resolve(Path.of("Library", "Application Support", "Yakooo"))
                : home.resolve(".yakooo");
        return data.resolve("yakooo.sqlite3");
    }

    private static String initialAddress(String configured) {
        if (configured != null && !configured.isBlank()) {
            try {
                return PlannerApi.normalizeAddress(configured);
            } catch (IllegalArgumentException invalid) {
                LOG.log(System.Logger.Level.DEBUG, "Invalid configured backend address", invalid);
            }
        }
        return DEFAULT_BACKEND;
    }

    private VBox buildNavigation(Image logo) {
        ImageView brandMark = new ImageView(logo);
        brandMark.setId("brand-logo");
        brandMark.setFitWidth(44);
        brandMark.setPreserveRatio(true);
        HBox brand = new HBox(10, brandMark, label("Yakooo", "brand-name"));
        brand.setAlignment(Pos.CENTER_LEFT);

        Button addList = button("+", "rail-add", this::openListEditor);
        addList.setId("add-list");
        addList.setAccessibleText("新建清单");
        addList.setTooltip(new Tooltip("新建清单"));
        addList.disableProperty().bind(writesBlocked);
        HBox listHeading = new HBox(label("清单", "rail-caption"), spacer(), addList);
        listHeading.setAlignment(Pos.CENTER_LEFT);
        VBox navigation = new VBox(10, label("智能视图", "rail-caption"), smartLinks, listHeading, listLinks);
        navigation.getStyleClass().add("navigation-items");
        ScrollPane scroll = new ScrollPane(navigation);
        scroll.getStyleClass().add("rail-scroll");
        scroll.setFitToWidth(true);
        scroll.setHbarPolicy(ScrollPane.ScrollBarPolicy.NEVER);
        VBox.setVgrow(scroll, Priority.ALWAYS);

        Circle connectionDot = new Circle(3.5);
        connectionDot.getStyleClass().add("connection-dot");
        connection.setGraphic(connectionDot);
        connection.setGraphicTextGap(8);
        connection.setId("sync-status");
        syncAddress.setMaxWidth(167);
        syncDetail.setWrapText(true);
        syncDetail.setMaxWidth(167);
        syncDetail.setId("sync-detail");
        showBackendAddress();
        Button syncNow = button("立即同步", "sync-control", () -> sync.request());
        syncNow.setId("sync-now");
        Button settings = button("设置", "sync-control", this::openSyncSettings);
        settings.setId("sync-settings");
        VBox connectionInfo = new VBox(6, connection, syncAddress, syncDetail, new HBox(6, syncNow, settings));
        connectionInfo.getStyleClass().add("connection-info");
        VBox rail = new VBox(28, brand, scroll, connectionInfo);
        rail.getStyleClass().add("navigation-rail");
        return rail;
    }

    private void buildWorkspace() {
        content.getStyleClass().add("workspace");
        heading.setMinWidth(0);
        VBox title = new VBox(6, date, heading);
        title.setMinWidth(0);
        HBox.setHgrow(title, Priority.ALWAYS);
        progress.setMaxWidth(Double.MAX_VALUE);
        suggestionsToggle.setId("show-suggestions");
        suggestionsToggle.disableProperty().bind(writesBlocked);
        suggestionsAction.setAlignment(Pos.CENTER_RIGHT);
        VBox summary = new VBox(9, suggestionsAction, doneCount, progress);
        summary.getStyleClass().add("progress-summary");
        HBox top = new HBox(16, title, summary);
        top.getStyleClass().add("view-header-content");
        top.setAlignment(Pos.BOTTOM_LEFT);
        StackPane header = new StackPane(headerMotif(), top);
        header.getStyleClass().add("view-header");
        Rectangle headerClip = new Rectangle();
        headerClip.widthProperty().bind(header.widthProperty());
        headerClip.heightProperty().bind(header.heightProperty());
        headerClip.setArcWidth(30);
        headerClip.setArcHeight(30);
        header.setClip(headerClip);

        quickTitle.setId("task-title-input");
        quickTitle.setPromptText("输入新任务…");
        quickTitle.setAccessibleText("新任务标题");
        quickTitle.getStyleClass().add("quick-title");
        quickTitle.disableProperty().bind(writesBlocked);
        HBox.setHgrow(quickTitle, Priority.ALWAYS);
        quickTitle.setOnAction(event -> quickAdd());
        quickDue.setId("quick-due-date");
        quickDue.setAccessibleText("新任务到期日");
        quickDue.setValue(today());
        quickDue.disableProperty().bind(writesBlocked);
        Button add = button("添加任务", "primary-button", this::quickAdd);
        add.setId("add-task");
        add.setMinWidth(Region.USE_PREF_SIZE);
        add.disableProperty().bind(writesBlocked.or(quickTitle.textProperty().isEmpty()));
        HBox composer = new HBox(10, quickTitle, quickDue, add);
        composer.getStyleClass().add("composer");
        composer.setAlignment(Pos.CENTER_LEFT);

        Button retry = button("刷新", "quiet-button", this::refresh);
        retry.setId("retry-connection");
        errorText.setWrapText(true);
        HBox.setHgrow(errorText, Priority.ALWAYS);
        error.getChildren().setAll(errorText, retry);
        error.setAlignment(Pos.CENTER_LEFT);
        error.getStyleClass().add("error-strip");
        visible(error, false);

        VBox empty = new VBox(10, label("✓", "empty-mark"), emptyTitle, emptyHint);
        empty.getStyleClass().add("empty-state");
        empty.setAlignment(Pos.CENTER);
        emptyHint.setWrapText(true);
        taskRows.setId("tasks-list");
        taskRows.getStyleClass().add("task-list");
        taskRows.setPlaceholder(empty);
        taskRows.setCellFactory(list -> new TaskCell());
        taskRows.getSelectionModel().selectedItemProperty().addListener((observable, before, selected) -> renderDetails(selected));
        VBox.setVgrow(taskRows, Priority.ALWAYS);
        VBox work = new VBox(15, header, composer, error, taskRows);
        work.getStyleClass().add("work-area");
        content.setCenter(work);

        details.getStyleClass().add("task-details");
        details.setId("task-details");
        BorderPane.setMargin(details, new Insets(24, 20, 22, 0));
    }

    private static Pane headerMotif() {
        Pane motif = new Pane();
        motif.setMouseTransparent(true);
        Circle glow = new Circle(128);
        glow.getStyleClass().add("header-glow");
        Circle ring = new Circle(156);
        ring.getStyleClass().add("header-orbit");
        Circle secondRing = new Circle(188);
        secondRing.getStyleClass().add("header-orbit-faint");
        for (Circle shape : List.of(glow, ring, secondRing)) {
            shape.centerXProperty().bind(motif.widthProperty().subtract(30));
            shape.setCenterY(-35);
            shape.setManaged(false);
        }
        motif.getChildren().setAll(secondRing, ring, glow);
        return motif;
    }

    private void renderNavigation() {
        smartLinks.getChildren().setAll(navButton(MY_DAY), navButton(IMPORTANT), navButton(PLANNED));
        listLinks.getChildren().setAll(lists.stream().map(View::list).map(this::navButton).toList());
    }

    private Button navButton(View target) {
        Label text = label(target.title(), "nav-title");
        text.setMaxWidth(132);
        HBox name = new HBox(10, navIcon(target.icon()), text);
        name.setAlignment(Pos.CENTER_LEFT);
        Button button = button("", "nav-button", () -> navigate(target));
        button.setGraphic(name);
        button.setContentDisplay(ContentDisplay.GRAPHIC_ONLY);
        button.setMaxWidth(Double.MAX_VALUE);
        button.setAccessibleText(target.title());
        button.setId("view-" + target.key());
        button.pseudoClassStateChanged(CURRENT, view.equals(target));
        return button;
    }

    private static StackPane navIcon(NavIcon icon) {
        Group strokes = switch (icon) {
            case SUN -> new Group(new Circle(9, 9, 3.3), new Line(9, 1.2, 9, 3), new Line(9, 15, 9, 16.8),
                    new Line(1.2, 9, 3, 9), new Line(15, 9, 16.8, 9), new Line(3.5, 3.5, 4.8, 4.8),
                    new Line(13.2, 13.2, 14.5, 14.5), new Line(3.5, 14.5, 4.8, 13.2), new Line(13.2, 4.8, 14.5, 3.5));
            case STAR -> new Group(new Polygon(9, 1.6, 11.2, 6.4, 16.4, 7, 12.6, 10.5,
                    13.7, 15.6, 9, 13, 4.3, 15.6, 5.4, 10.5, 1.6, 7, 6.8, 6.4));
            case CALENDAR -> new Group(new Rectangle(2.4, 4.1, 13.2, 11.7), new Line(2.4, 7.9, 15.6, 7.9),
                    new Line(6, 2.4, 6, 5.3), new Line(12, 2.4, 12, 5.3));
            case INBOX -> new Group(new Polygon(5, 3.5, 13, 3.5, 16, 9, 16, 15, 2, 15, 2, 9),
                    new Polyline(2, 9, 6, 9, 7.3, 11, 10.7, 11, 12, 9, 16, 9));
            case LIST -> new Group(new Line(6.5, 4.5, 15.5, 4.5), new Line(6.5, 9, 15.5, 9),
                    new Line(6.5, 13.5, 15.5, 13.5), new Circle(2.5, 4.5, 0.6), new Circle(2.5, 9, 0.6), new Circle(2.5, 13.5, 0.6));
        };
        for (Node stroke : strokes.getChildren()) {
            stroke.getStyleClass().add("nav-glyph");
        }
        StackPane iconBox = new StackPane(strokes);
        iconBox.setMinSize(20, 20);
        iconBox.setPrefSize(20, 20);
        iconBox.setMaxSize(20, 20);
        return iconBox;
    }

    private void navigate(View target) {
        if (mutating || view.equals(target)) {
            return;
        }
        changeView(target);
        refresh();
    }

    private void changeView(View target) {
        view = target;
        selectAfterLoad = 0;
        setSuggestionsOpen(false);
        taskRows.getSelectionModel().clearSelection();
        taskRows.getItems().clear();
        content.setRight(null);
        renderNavigation();
        renderHeading();
    }

    private void renderHeading() {
        heading.setText(view.title());
        date.setText(displayedDay.format(HEADER_DATE));
        long completed = taskRows.getItems().stream().filter(PlannerApi.Task::completed).count();
        int total = taskRows.getItems().size();
        doneCount.setText(total == 0 ? "0 项任务" : (total - completed) + " 项待办 · " + completed + " 项完成");
        progress.setProgress(total == 0 ? 0 : (double) completed / total);
        visible(quickDue, view.equals(PLANNED));
        visible(suggestionsAction, view.equals(MY_DAY));
    }

    private void setSuggestionsOpen(boolean open) {
        suggestionsOpen = open;
        suggestionsToggle.pseudoClassStateChanged(CURRENT, open);
        suggestionsToggle.setAccessibleText(open ? "关闭建议" : "打开建议");
    }

    private void closeSuggestions() {
        setSuggestionsOpen(false);
        content.setRight(null);
    }

    private void toggleSuggestions() {
        if (suggestionsOpen) {
            closeSuggestions();
            return;
        }
        taskRows.getSelectionModel().clearSelection();
        setSuggestionsOpen(true);
        suggestions = List.of();
        refresh();
    }

    private void renderSuggestions() {
        Button close = panelClose("关闭建议", "close-suggestions", this::closeSuggestions);
        HBox panelHeading = panelHeading("建议", close);
        VBox entries = new VBox(8);
        if (suggestions.isEmpty()) {
            String status = loading ? "正在读取建议…" : !localReady ? "暂时无法读取建议" : "没有可加入的建议";
            entries.getChildren().add(label(status, "detail-meta"));
        } else {
            for (PlannerApi.Task task : suggestions) {
                Label title = label(task.title(), "suggestion-title");
                title.setWrapText(true);
                VBox copy = new VBox(4, title, label(listName(task.listId()), "detail-meta"));
                copy.setMinWidth(0);
                HBox.setHgrow(copy, Priority.ALWAYS);
                Button add = button("+", "icon-button", () -> changeTask(() -> {
                    store.setInMyDay(task.id(), true);
                    return null;
                }));
                add.setId("add-suggestion-" + task.id());
                add.setAccessibleText("将「" + task.title() + "」加入我的一天");
                add.setTooltip(new Tooltip("加入我的一天"));
                add.disableProperty().bind(writesBlocked);
                HBox entry = new HBox(8, copy, add);
                entry.getStyleClass().add("suggestion-entry");
                entry.setAlignment(Pos.CENTER_LEFT);
                entries.getChildren().add(entry);
            }
        }
        showSidePanel(panelHeading, entries);
    }

    private void renderDetails(PlannerApi.Task task) {
        if (task == null) {
            if (suggestionsOpen) {
                renderSuggestions();
            } else {
                content.setRight(null);
            }
            return;
        }
        setSuggestionsOpen(false);
        Button close = panelClose("关闭任务详情", "close-task-details", () -> taskRows.getSelectionModel().clearSelection());

        Label context = label(listName(task.listId()), "detail-context");
        context.setMaxWidth(190);
        Label title = label(task.title(), "detail-title");
        title.setWrapText(true);
        Label due = label(task.dueDate() == null ? "未设置" : task.dueDate().format(DUE_DATE), "detail-value");
        due.setAlignment(Pos.CENTER_RIGHT);
        HBox dateRow = new HBox(8, label("到期日", "detail-meta"), spacer(), due);
        dateRow.setAlignment(Pos.CENTER_LEFT);
        dateRow.getStyleClass().add("detail-date-row");
        boolean hasNotes = task.notes() != null && !task.notes().isBlank();
        Label notes = label(hasNotes ? task.notes() : "未添加备注", hasNotes ? "detail-notes" : "detail-meta");
        notes.setWrapText(true);
        VBox noteField = new VBox(5, label("备注", "detail-meta"), notes);

        Button edit = button("编辑", "primary-button", () -> openTaskEditor(task));
        edit.setId("edit-task");
        edit.setAccessibleText("编辑任务");
        Button myDay = button(task.inMyDay() ? "移出我的一天" : "加入我的一天", "secondary-button", () ->
                changeTask(() -> { store.setInMyDay(task.id(), !task.inMyDay()); return null; }));
        myDay.setId("toggle-my-day");
        Button remove = button("删除任务", "danger-button", () -> confirmDelete(task));
        remove.setId("delete-task");
        for (Button action : List.of(edit, myDay, remove)) {
            action.disableProperty().bind(writesBlocked);
        }
        HBox actions = new HBox(8, edit, myDay);
        actions.setAlignment(Pos.CENTER_LEFT);
        VBox fields = new VBox(15, new VBox(8, new HBox(context), title), dateRow, noteField, actions, remove);
        showSidePanel(panelHeading("任务详情", close), fields);
    }

    private static Button panelClose(String accessibleText, String id, Runnable action) {
        Button close = button("×", "icon-button", action);
        close.setId(id);
        close.setAccessibleText(accessibleText);
        close.setTooltip(new Tooltip(accessibleText));
        return close;
    }

    private static HBox panelHeading(String title, Button close) {
        HBox row = new HBox(label(title, "detail-heading"), spacer(), close);
        row.getStyleClass().add("detail-heading-row");
        row.setAlignment(Pos.CENTER_LEFT);
        return row;
    }

    private void showSidePanel(HBox panelHeading, VBox fields) {
        fields.getStyleClass().add("detail-fields");
        ScrollPane body = new ScrollPane(fields);
        body.setFitToWidth(true);
        body.setHbarPolicy(ScrollPane.ScrollBarPolicy.NEVER);
        body.getStyleClass().add("detail-scroll");
        VBox.setVgrow(body, Priority.ALWAYS);
        details.getChildren().setAll(panelHeading, body);
        content.setRight(details);
    }

    private void refresh() {
        if (mutating) {
            return;
        }
        long generation = ++loadGeneration;
        View target = view;
        boolean includeSuggestions = target.equals(MY_DAY) && suggestionsOpen;
        loading = true;
        visible(error, false);
        renderStatus();
        if (includeSuggestions) {
            renderSuggestions();
        }
        submit(() -> readSnapshot(target, includeSuggestions), (snapshot, failure) -> {
            if (generation != loadGeneration) {
                return;
            }
            loading = false;
            localReady = failure == null;
            if (failure != null) {
                suggestions = List.of();
                showError(failure);
            } else {
                lists = snapshot.lists();
                suggestions = snapshot.suggestions();
                LocalDate previousDay = displayedDay;
                displayedDay = today();
                if (previousDay.equals(quickDue.getValue())) {
                    quickDue.setValue(displayedDay);
                }
                PlannerApi.Task current = taskRows.getSelectionModel().getSelectedItem();
                long selected = selectAfterLoad != 0 ? selectAfterLoad : current == null ? 0 : current.id();
                selectAfterLoad = 0;
                view = snapshot.view();
                List<PlannerApi.Task> tasks = view.equals(PLANNED) ? sortedPlan(snapshot.tasks()) : snapshot.tasks();
                taskRows.getItems().setAll(tasks);
                taskRows.getSelectionModel().clearSelection();
                tasks.stream().filter(task -> task.id() == selected).findFirst().ifPresent(task -> {
                    taskRows.getSelectionModel().select(task);
                    taskRows.scrollTo(task);
                });
                taskRows.refresh();
                renderNavigation();
                renderHeading();
            }
            if (suggestionsOpen) {
                renderSuggestions();
            }
            renderStatus();
        });
    }

    private Snapshot readSnapshot(View requested, boolean includeSuggestions) throws SQLException {
        synchronized (store) {
            List<PlannerApi.TaskList> availableLists = store.lists();
            View actualView = requested.listId() == null ? requested : availableLists.stream()
                    .filter(list -> list.id() == requested.listId()).findFirst().map(View::list).orElse(MY_DAY);
            return new Snapshot(actualView, availableLists, store.tasks(actualView.filter()),
                    includeSuggestions ? store.tasks("view=my-day-suggestions") : List.of());
        }
    }

    private List<PlannerApi.Task> sortedPlan(List<PlannerApi.Task> tasks) {
        return tasks.stream().sorted(Comparator.comparing(task -> PlannerDates.scheduledDay(task, zone),
                Comparator.nullsLast(Comparator.naturalOrder()))).toList();
    }

    private void quickAdd() {
        String title = quickTitle.getText().strip();
        if (title.isEmpty() || writesBlocked.get()) {
            return;
        }
        if (title.codePointCount(0, title.length()) > 255) {
            showError("任务标题最多 255 个字符。");
            return;
        }
        LocalDate due = view.equals(PLANNED) ? quickDue.getValue() : null;
        if (view.equals(PLANNED) && due == null) {
            showError("请为计划中的任务选择到期日。");
            return;
        }
        var draft = new PlannerApi.TaskDraft(view.listId(), title, null, due, view.equals(IMPORTANT), view.equals(MY_DAY));
        mutate(() -> store.createTask(draft), created -> {
            quickTitle.clear();
            selectAfterLoad = created.id();
        }, message -> {});
    }

    private void openSyncSettings() {
        TextField input = new TextField(backendAddress);
        input.setId("sync-url-input");
        Label message = label("", "error-text");
        message.setWrapText(true);
        Dialog<Void> dialog = editor("同步设置", new VBox(9, fieldLabel("后端地址", input), input, message));
        onSave(dialog, () -> {
            String address;
            try {
                address = PlannerApi.normalizeAddress(input.getText());
            } catch (IllegalArgumentException invalid) {
                message.setText("请输入有效的 HTTP 或 HTTPS 后端地址。");
                return;
            }
            setDialogBusy(dialog, true);
            submit(() -> {
                store.setBackendUrl(address);
                return store.pendingCount();
            }, (pending, failure) -> {
                if (failure != null) {
                    dialogError(dialog, message, "无法保存本机的同步设置。");
                    return;
                }
                backendAddress = address;
                networkStatus = new PlannerSync.Status(PlannerSync.State.WAITING, pending, "正在连接所选后端。");
                showBackendAddress();
                renderStatus();
                sync.useAddress(address);
                dialog.close();
            });
        });
        dialog.show();
        Platform.runLater(input::requestFocus);
    }

    private void showBackendAddress() {
        syncAddress.setText(backendAddress);
        syncAddress.setTooltip(new Tooltip(backendAddress));
    }

    private void openListEditor() {
        TextField name = new TextField();
        name.setId("list-name-input");
        name.setPromptText("例如：工作、生活");
        Label message = label("", "error-text");
        Dialog<Void> dialog = editor("新建清单", new VBox(9, fieldLabel("清单名称", name), name, message));
        onSave(dialog, () -> {
            String value = name.getText().strip();
            if (value.isBlank() || value.codePointCount(0, value.length()) > 150) {
                message.setText("清单名称需要 1–150 个字符。");
                return;
            }
            setDialogBusy(dialog, true);
            mutate(() -> store.createList(value), created -> {
                dialog.close();
                changeView(View.list(created));
            }, reason -> dialogError(dialog, message, reason));
        });
        dialog.show();
        Platform.runLater(name::requestFocus);
    }

    private void openTaskEditor(PlannerApi.Task task) {
        TextField title = new TextField(task.title());
        title.setId("edit-task-title");
        TextArea notes = new TextArea(task.notes() == null ? "" : task.notes());
        notes.setId("edit-task-notes");
        notes.setPrefRowCount(4);
        notes.setWrapText(true);
        DatePicker due = datePicker(task.dueDate());
        due.setId("edit-task-date");
        Button clearDue = button("清空", "quiet-button", () -> due.setValue(null));
        clearDue.setId("clear-task-date");
        clearDue.setDisable(task.recurring());
        HBox dateRow = new HBox(8, due, clearDue);
        dateRow.setAlignment(Pos.CENTER_LEFT);
        ComboBox<PlannerApi.TaskList> list = new ComboBox<>(FXCollections.observableArrayList(lists));
        list.setId("edit-task-list");
        list.setMaxWidth(Double.MAX_VALUE);
        list.setConverter(new StringConverter<>() {
            @Override public String toString(PlannerApi.TaskList value) { return value == null ? "" : value.name(); }
            @Override public PlannerApi.TaskList fromString(String value) { throw new UnsupportedOperationException(); }
        });
        lists.stream().filter(item -> item.id() == task.listId()).findFirst().ifPresent(list::setValue);
        Label message = label("", "error-text");
        VBox form = new VBox(8, fieldLabel("标题", title), title, fieldLabel("清单", list), list,
                fieldLabel("到期日", due), dateRow, fieldLabel("备注", notes), notes, message);
        Dialog<Void> dialog = editor("编辑任务", form);
        onSave(dialog, () -> {
            String value = title.getText().equals(task.title()) ? task.title() : title.getText().strip();
            if (value.isBlank() || value.codePointCount(0, value.length()) > 255 || list.getValue() == null) {
                message.setText("请填写 1–255 个字符的标题并选择清单。");
                return;
            }
            String editedNotes = notes.getText();
            String note = editedNotes.equals(Objects.requireNonNullElse(task.notes(), "")) ? task.notes()
                    : editedNotes.isBlank() ? null : editedNotes.strip();
            var draft = new PlannerApi.TaskEdit(list.getValue().id(), value, note, due.getValue(), task.important());
            setDialogBusy(dialog, true);
            mutate(() -> store.updateTask(task, draft), saved -> {
                selectAfterLoad = saved.id();
                dialog.close();
            }, reason -> dialogError(dialog, message, reason));
        });
        dialog.show();
        Platform.runLater(title::requestFocus);
    }

    private ContextMenu dueDateMenu(PlannerApi.Task task) {
        LocalDate date = today();
        MenuItem choose = dueDateAction("due-date-pick", "选择日期…", () -> openDueDateEditor(task));
        MenuItem clear = dueDateAction("due-date-clear", "清除到期日", () -> changeDueDate(task, null));
        if (task.dueDate() == null || task.recurring()) {
            clear.disableProperty().unbind();
            clear.setDisable(true);
        }
        return new ContextMenu(
                dueDatePreset(task, "due-date-today", "今天", date),
                dueDatePreset(task, "due-date-tomorrow", "明天", date.plusDays(1)),
                dueDatePreset(task, "due-date-next-week", "下周", PlannerDates.nextMonday(date)),
                choose, new SeparatorMenuItem(), clear);
    }

    private MenuItem dueDatePreset(PlannerApi.Task task, String id, String title, LocalDate date) {
        return dueDateAction(id, title + " · " + date.format(DUE_DATE), () -> changeDueDate(task, date));
    }

    private MenuItem dueDateAction(String id, String title, Runnable action) {
        MenuItem item = new MenuItem(title);
        item.setId(id);
        item.disableProperty().bind(writesBlocked);
        item.setOnAction(event -> action.run());
        return item;
    }

    private void changeDueDate(PlannerApi.Task task, LocalDate date) {
        changeTask(() -> {
            store.setDueDate(task.id(), date);
            return null;
        });
    }

    private void openDueDateEditor(PlannerApi.Task task) {
        DatePicker due = datePicker(task.dueDate() == null ? today() : task.dueDate());
        due.setId("quick-edit-task-date");
        Label message = label("", "error-text");
        Dialog<Void> dialog = editor("更改到期日", new VBox(8, fieldLabel("到期日", due), due, message));
        onSave(dialog, () -> {
            LocalDate value = due.getValue();
            if (value == null) {
                message.setText("请选择到期日。");
                return;
            }
            setDialogBusy(dialog, true);
            mutate(() -> {
                store.setDueDate(task.id(), value);
                return null;
            }, saved -> dialog.close(), reason -> dialogError(dialog, message, reason));
        });
        dialog.show();
        Platform.runLater(due::requestFocus);
    }

    private void confirmDelete(PlannerApi.Task task) {
        ButtonType remove = new ButtonType("删除", ButtonBar.ButtonData.OK_DONE);
        Alert prompt = new Alert(Alert.AlertType.CONFIRMATION, "删除「" + task.title() + "」？", ButtonType.CANCEL, remove);
        prompt.initOwner(stage);
        prompt.setTitle("删除任务");
        prompt.setHeaderText(null);
        prompt.getDialogPane().getStylesheets().add(stylesheet);
        prompt.getDialogPane().getStyleClass().add("planner-dialog");
        prompt.showAndWait().filter(remove::equals).ifPresent(result ->
                changeTask(() -> { store.deleteTask(task.id()); return null; }));
    }

    private Dialog<Void> editor(String title, VBox form) {
        Dialog<Void> dialog = new Dialog<>();
        dialog.initOwner(stage);
        dialog.setTitle(title);
        dialog.setHeaderText(title);
        dialog.getDialogPane().getStylesheets().add(stylesheet);
        dialog.getDialogPane().getStyleClass().add("planner-dialog");
        dialog.getDialogPane().setContent(form);
        dialog.getDialogPane().getButtonTypes().setAll(ButtonType.CANCEL, ButtonType.OK);
        ((Button) dialog.getDialogPane().lookupButton(ButtonType.CANCEL)).setText("取消");
        Button save = (Button) dialog.getDialogPane().lookupButton(ButtonType.OK);
        save.setText("保存");
        save.setId("save-dialog");
        save.getStyleClass().add("primary-button");
        return dialog;
    }

    private void onSave(Dialog<Void> dialog, Runnable save) {
        dialog.getDialogPane().lookupButton(ButtonType.OK).addEventFilter(ActionEvent.ACTION, event -> {
            event.consume();
            save.run();
        });
    }

    private void setDialogBusy(Dialog<Void> dialog, boolean busy) {
        dialog.getDialogPane().getContent().setDisable(busy);
        dialog.getDialogPane().lookupButton(ButtonType.OK).setDisable(busy);
    }

    private void dialogError(Dialog<Void> dialog, Label message, String reason) {
        setDialogBusy(dialog, false);
        message.setText(reason);
    }

    private void changeTask(Callable<Void> change) {
        mutate(change, value -> {}, message -> {});
    }

    private <T> void mutate(Callable<T> operation, Consumer<T> success, Consumer<String> onError) {
        if (writesBlocked.get()) {
            return;
        }
        mutating = true;
        visible(error, false);
        renderStatus();
        submit(operation, (result, failure) -> {
            mutating = false;
            if (failure == null) {
                success.accept(result);
                refresh();
                sync.request();
            } else {
                String reason = showError(failure);
                onError.accept(reason);
                renderStatus();
            }
        });
    }

    private <T> void submit(Callable<T> request, BiConsumer<T, Exception> done) {
        worker.execute(() -> {
            try {
                T result = request.call();
                Platform.runLater(() -> { if (!closing) done.accept(result, null); });
            } catch (Exception failure) {
                Platform.runLater(() -> { if (!closing) done.accept(null, failure); });
            }
        });
    }

    private void syncUpdated(PlannerSync.Status status, boolean changed) {
        if (closing) {
            return;
        }
        networkStatus = status;
        renderStatus();
        if (changed || !displayedDay.equals(today())) {
            refresh();
        }
    }

    private void renderStatus() {
        writesBlocked.set(!localReady || loading || mutating);
        var state = networkStatus.state();
        int pending = networkStatus.pending();
        String queue = pending + " 项待同步";
        connection.setText(switch (state) {
            case WAITING -> pending == 0 ? "本地存储 · 等待同步" : queue;
            case SYNCING -> pending == 0 ? "正在同步" : "正在同步 · " + pending;
            case SYNCED -> "已与后端同步";
            case OFFLINE -> pending == 0 ? "离线 · 本地可用" : "离线 · " + queue;
            case BLOCKED -> pending == 0 ? "同步受阻" : "同步受阻 · " + queue;
        });
        syncDetail.setText(networkStatus.detail());
        visible(syncDetail, state == PlannerSync.State.BLOCKED);
        connection.pseudoClassStateChanged(OFFLINE, state == PlannerSync.State.OFFLINE || state == PlannerSync.State.BLOCKED);
        connection.pseudoClassStateChanged(PENDING, state == PlannerSync.State.WAITING || state == PlannerSync.State.SYNCING);
        emptyTitle.setText(loading ? "正在读取任务…" : !localReady ? "暂时无法读取任务" : view.equals(MY_DAY) ? "今天还没有任务" : "暂无任务");
        emptyHint.setText(loading || !localReady ? "" : "在上方输入标题，按回车添加任务。");
    }

    private String showError(Exception failure) {
        LOG.log(System.Logger.Level.DEBUG, "Local task operation failed", failure);
        String message = switch (failure) {
            case IllegalArgumentException invalid -> Objects.requireNonNullElse(invalid.getMessage(), "任务内容无效。");
            default -> "无法读取或保存本地任务，请检查本地数据库。";
        };
        showError(message);
        return message;
    }

    private void showError(String message) {
        errorText.setText(message);
        visible(error, true);
    }

    private String listName(long id) {
        return lists.stream().filter(list -> list.id() == id).map(PlannerApi.TaskList::name).findFirst().orElse("任务");
    }

    private LocalDate today() {
        return LocalDate.now(zone);
    }

    @Override
    public void stop() {
        closing = true;
        worker.shutdownNow();
        if (sync != null) {
            sync.close();
        }
        if (store != null) {
            try {
                store.close();
            } catch (SQLException failure) {
                LOG.log(System.Logger.Level.DEBUG, "Local database could not be closed", failure);
            }
        }
    }

    private final class TaskCell extends ListCell<PlannerApi.Task> {
        private final ToggleButton complete = new ToggleButton();
        private final ToggleButton star = new ToggleButton();
        private final Button schedule = new Button();
        private final Label title = label("", "task-title");
        private final Label metadata = label("", "task-meta");
        private final Label section = label("", "planned-group");
        private final HBox row = new HBox(14);
        private final VBox rowLayout = new VBox(4, section, row);

        TaskCell() {
            setContentDisplay(ContentDisplay.GRAPHIC_ONLY);
            complete.getStyleClass().add("complete-toggle");
            star.getStyleClass().add("star-toggle");
            schedule.getStyleClass().add("schedule-button");
            schedule.setGraphic(navIcon(NavIcon.CALENDAR));
            schedule.setAccessibleText("更改到期日");
            schedule.setTooltip(new Tooltip("更改到期日"));
            complete.disableProperty().bind(writesBlocked);
            star.disableProperty().bind(writesBlocked);
            schedule.disableProperty().bind(writesBlocked);
            schedule.setOnAction(event -> dueDateMenu(getItem()).show(schedule, Side.BOTTOM, 0, 5));
            setOnContextMenuRequested(event -> {
                if (!event.isConsumed() && !isEmpty() && !writesBlocked.get()) {
                    dueDateMenu(getItem()).show(this, event.getScreenX(), event.getScreenY());
                    event.consume();
                }
            });
            complete.setOnAction(event -> {
                PlannerApi.Task item = getItem();
                complete.setSelected(item.completed());
                changeTask(() -> { store.setCompleted(item.id(), !item.completed()); return null; });
            });
            star.setOnAction(event -> {
                PlannerApi.Task item = getItem();
                star.setSelected(item.important());
                changeTask(() -> { store.setImportant(item.id(), !item.important()); return null; });
            });
            VBox copy = new VBox(4, title, metadata);
            copy.setAlignment(Pos.CENTER_LEFT);
            copy.setMinWidth(0);
            HBox.setHgrow(copy, Priority.ALWAYS);
            HBox actions = new HBox(2, schedule, star);
            actions.setAlignment(Pos.CENTER_RIGHT);
            row.getChildren().setAll(complete, copy, actions);
            row.setAlignment(Pos.CENTER_LEFT);
            row.getStyleClass().add("task-card");
            visible(section, false);
        }

        @Override
        protected void updateItem(PlannerApi.Task task, boolean empty) {
            super.updateItem(task, empty);
            if (empty || task == null) {
                setGraphic(null);
                setId(null);
                setAccessibleText(null);
                return;
            }
            setId("task-row-" + task.id());
            setAccessibleText(task.title());
            title.setText(task.title());
            boolean overdue = !task.completed() && task.dueDate() != null && task.dueDate().isBefore(displayedDay);
            String timing = "";
            if (task.dueDate() != null) {
                timing = (overdue ? "逾期 · " : "到期 · ") + task.dueDate().format(DUE_DATE);
            } else if (task.remindAt() != null) {
                timing = "提醒 · " + task.remindAt().atZone(zone).format(REMINDER_TIME);
            }
            String list = view.listId() == null ? listName(task.listId()) : "";
            metadata.setText(list.isEmpty() || timing.isEmpty() ? list + timing : list + "   /   " + timing);
            visible(metadata, !metadata.getText().isEmpty());
            metadata.pseudoClassStateChanged(PseudoClass.getPseudoClass("overdue"), overdue);
            row.pseudoClassStateChanged(DONE, task.completed());
            complete.setId("complete-task-" + task.id());
            complete.setSelected(task.completed());
            complete.setText(task.completed() ? "✓" : "");
            complete.setAccessibleText(task.completed() ? "重新打开任务" : "完成任务");
            star.setId("star-task-" + task.id());
            star.setSelected(task.important());
            star.setText(task.important() ? "★" : "☆");
            star.setAccessibleText(task.important() ? "取消标星" : "标为重要");
            schedule.setId("schedule-task-" + task.id());
            updateSection(task);
            setGraphic(rowLayout);
        }

        private void updateSection(PlannerApi.Task task) {
            if (!view.equals(PLANNED)) {
                visible(section, false);
                return;
            }
            PlannerDates.Group group = PlannerDates.group(PlannerDates.scheduledDay(task, zone), displayedDay);
            int previousIndex = getIndex() - 1;
            boolean firstInGroup = previousIndex < 0 || group != PlannerDates.group(
                    PlannerDates.scheduledDay(getListView().getItems().get(previousIndex), zone), displayedDay);
            section.setText(group.title());
            section.setId(firstInGroup ? "planned-group-" + group.name().toLowerCase(Locale.ROOT).replace('_', '-') : null);
            section.pseudoClassStateChanged(PseudoClass.getPseudoClass("overdue"), group == PlannerDates.Group.OVERDUE);
            visible(section, firstInGroup);
        }
    }

    private static Label label(String value, String style) {
        Label label = new Label(value);
        label.getStyleClass().add(style);
        return label;
    }

    private static Label fieldLabel(String value, Node input) {
        Label label = label(value, "field-label");
        label.setLabelFor(input);
        return label;
    }

    private static Button button(String value, String style, Runnable action) {
        Button button = new Button(value);
        button.getStyleClass().add(style);
        button.setOnAction(event -> action.run());
        return button;
    }

    private static DatePicker datePicker(LocalDate value) {
        DatePicker picker = new DatePicker(value);
        picker.setEditable(false);
        picker.setPromptText("选择到期日");
        picker.setPrefWidth(142);
        return picker;
    }

    private static Region spacer() {
        Region region = new Region();
        HBox.setHgrow(region, Priority.ALWAYS);
        return region;
    }

    private static void visible(Node node, boolean shown) {
        node.setVisible(shown);
        node.setManaged(shown);
    }

    public static void main(String[] args) {
        launch(args);
    }
}
