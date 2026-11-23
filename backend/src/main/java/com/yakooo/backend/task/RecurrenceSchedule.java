package com.yakooo.backend.task;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.TemporalAdjusters;
import java.util.EnumSet;

import com.yakooo.backend.task.model.TaskRecurrence;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

final class RecurrenceSchedule {

    private RecurrenceSchedule() {
    }

    static LocalDate nextDueDate(TaskRecurrence rule, LocalDate previousDate, JsonMapper jsonMapper) {
        int interval = rule.getIntervalCount();
        LocalDate anchor = rule.getAnchorDate();
        return switch (rule.getFrequency()) {
            case DAILY -> previousDate.plusDays(interval);
            case WEEKDAYS -> previousDate.plusDays(switch (previousDate.getDayOfWeek()) {
                case FRIDAY -> 3;
                case SATURDAY -> 2;
                default -> 1;
            });
            case WEEKLY -> nextWeeklyDate(previousDate, interval, weeklyDays(rule, jsonMapper));
            case MONTHLY -> atAnchorDay(YearMonth.from(previousDate).plusMonths(interval), anchor);
            case YEARLY -> atAnchorDay(YearMonth.of(previousDate.getYear(), anchor.getMonth()).plusYears(interval), anchor);
        };
    }

    private static LocalDate atAnchorDay(YearMonth month, LocalDate anchor) {
        return month.atDay(Math.min(anchor.getDayOfMonth(), month.lengthOfMonth()));
    }

    private static LocalDate nextWeeklyDate(LocalDate previousDate, int interval, EnumSet<DayOfWeek> days) {
        LocalDate weekStart = previousDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        for (DayOfWeek day : days) {
            LocalDate candidate = weekStart.plusDays(day.getValue() - 1);
            if (candidate.isAfter(previousDate)) {
                return candidate;
            }
        }
        return weekStart.plusWeeks(interval).plusDays(days.iterator().next().getValue() - 1);
    }

    private static EnumSet<DayOfWeek> weeklyDays(TaskRecurrence rule, JsonMapper jsonMapper) {
        if (rule.getRuleDetails() == null) {
            return EnumSet.of(rule.getAnchorDate().getDayOfWeek());
        }
        JsonNode days = jsonMapper.readTree(rule.getRuleDetails()).path("daysOfWeek");
        if (!days.isArray() || days.isEmpty()) {
            throw new IllegalArgumentException("Weekly recurrence requires a non-empty daysOfWeek array");
        }
        EnumSet<DayOfWeek> selected = EnumSet.noneOf(DayOfWeek.class);
        for (JsonNode day : days) {
            if (!day.isIntegralNumber() || !day.canConvertToInt() || day.asInt() < 1 || day.asInt() > 7) {
                throw new IllegalArgumentException("daysOfWeek must contain ISO weekdays from 1 to 7");
            }
            selected.add(DayOfWeek.of(day.asInt()));
        }
        return selected;
    }
}
