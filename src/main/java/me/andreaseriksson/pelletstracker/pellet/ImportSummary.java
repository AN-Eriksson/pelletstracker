package me.andreaseriksson.pelletstracker.pellet;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDate;
import java.util.List;

/**
 * What a CSV import changes (preview) or changed (import).
 *
 * @param days      days with an amount in the file
 * @param from      the first of those days, null if there are none
 * @param to        the last of those days, null if there are none
 * @param totalKg   the file's amounts added up
 * @param created   days the user had no entry for
 * @param updated   days whose amount the file changes
 * @param unchanged days that already have the file's amount
 * @param errors    problems in the file, one per line ("rad N: …"); nothing is saved while there are any
 */
public record ImportSummary(
        int days,
        @JsonFormat(pattern = "yyyy-MM-dd") LocalDate from,
        @JsonFormat(pattern = "yyyy-MM-dd") LocalDate to,
        long totalKg,
        int created,
        int updated,
        int unchanged,
        List<String> errors) {
}
