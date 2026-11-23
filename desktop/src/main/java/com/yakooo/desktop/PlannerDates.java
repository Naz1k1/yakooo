package com.yakooo.desktop;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;

final class PlannerDates {

    enum Group {
        OVERDUE("逾期"), TODAY("今天"), TOMORROW("明天"), THIS_WEEK("本周"), LATER("以后");

        private final String title;

        Group(String title) {
            this.title = title;
        }

        String title() {
            return title;
        }
    }

    private PlannerDates() {
    }

    static LocalDate scheduledDay(PlannerApi.Task task, ZoneId zone) {
        if (task.dueDate() != null) {
            return task.dueDate();
        }
        return task.remindAt() == null ? null : task.remindAt().atZone(zone).toLocalDate();
    }

    static Group group(LocalDate scheduled, LocalDate today) {
        if (scheduled == null) {
            return Group.LATER;
        }
        if (scheduled.isBefore(today)) {
            return Group.OVERDUE;
        }
        if (scheduled.equals(today)) {
            return Group.TODAY;
        }
        if (scheduled.equals(today.plusDays(1))) {
            return Group.TOMORROW;
        }
        return scheduled.isBefore(nextMonday(today)) ? Group.THIS_WEEK : Group.LATER;
    }

    static LocalDate nextMonday(LocalDate today) {
        return today.with(TemporalAdjusters.next(DayOfWeek.MONDAY));
    }
}
