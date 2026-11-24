package com.yakooo.backend.task;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

final class TaskInput {

    private TaskInput() {
    }

    static String requireText(String value, String field, int maxLength) {
        if (value == null || value.isBlank() || value.codePointCount(0, value.length()) > maxLength) {
            throw badRequest(field + " must be non-blank and no more than " + maxLength + " characters");
        }
        return value;
    }

    static String validateNotes(String notes) {
        if (notes != null && notes.getBytes(StandardCharsets.UTF_8).length > 65_535) {
            throw badRequest("notes must be no more than 65535 bytes in UTF-8");
        }
        return notes;
    }

    static Long parseId(JsonNode value, String field) {
        if (value == null || value.isNull()) {
            return null;
        }
        if (value.isIntegralNumber() && value.canConvertToLong() && value.asLong() > 0) {
            return value.asLong();
        }
        throw badRequest(field + " must be a positive integer");
    }

    static LocalDate parseDate(String value, String field) {
        if (value == null) {
            return null;
        }
        try {
            LocalDate date = LocalDate.parse(value);
            if (value.length() == 10 && date.getYear() >= 1000) {
                return date;
            }
        } catch (DateTimeParseException ex) {
            throw badRequest(field + " must be a valid yyyy-mm-dd date");
        }
        throw badRequest(field + " must be a valid yyyy-mm-dd date");
    }

    static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
