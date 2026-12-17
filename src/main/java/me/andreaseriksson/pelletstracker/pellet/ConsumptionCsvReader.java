package me.andreaseriksson.pelletstracker.pellet;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.regex.Pattern;

/**
 * Reads consumption from CSV: the file {@link ConsumptionCsvWriter} writes, or a spreadsheet in the same
 * shape (first column a date YYYY-MM-DD, second the number of sacks). Same rules as
 * scripts/import_numbers_csv.py:
 * <ul>
 *   <li>';', ',' or tab as separator (taken from the first line that starts with a date), quoted cells
 *       allowed, so "0,5" in a comma-separated file works;</li>
 *   <li>lines whose first cell is not a date (headers, titles) are skipped, and so are days with an empty
 *       amount or 0;</li>
 *   <li>decimal comma or point, spaces ignored; sacks × 16 must be whole kilograms above 0;</li>
 *   <li>a date twice in the file, a date after today or an impossible date is an error. Every error is
 *       collected, with its line number, so the user can fix the file in one go.</li>
 * </ul>
 */
public final class ConsumptionCsvReader {

    private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final Pattern DATE_THEN_SEPARATOR = Pattern.compile("^\"?\\d{4}-\\d{2}-\\d{2}\"?([;,\\t])");
    private static final BigDecimal SACK_KG = BigDecimal.valueOf(ConsumptionCsvWriter.SACK_KG);

    /**
     * @param kgByDate the amounts per day, in date order
     * @param errors   one message per problem, in Swedish, starting with "rad N:"; empty when the file is fine
     */
    public record Result(SortedMap<LocalDate, Integer> kgByDate, List<String> errors) {
    }

    private ConsumptionCsvReader() {
    }

    public static Result read(String csv, LocalDate today) {
        String text = csv.startsWith("\uFEFF") ? csv.substring(1) : csv;
        String[] lines = text.split("\r\n|\r|\n", -1);
        char separator = findSeparator(lines);

        SortedMap<LocalDate, Integer> kgByDate = new TreeMap<>();
        List<String> errors = new ArrayList<>();

        for (int i = 0; i < lines.length; i++) {
            int lineNo = i + 1;
            List<String> cells = split(lines[i], separator);
            if (cells.size() < 2 || !DATE.matcher(cells.get(0)).matches()) {
                continue;
            }
            String amount = cells.get(1);
            if (amount.isEmpty()) {
                continue; // nothing logged that day
            }

            LocalDate day;
            try {
                day = LocalDate.parse(cells.get(0));
            } catch (DateTimeException e) {
                errors.add("rad %d: %s är inget giltigt datum".formatted(lineNo, cells.get(0)));
                continue;
            }

            BigDecimal sacks;
            try {
                sacks = new BigDecimal(amount.replaceAll("[\\s\\u00A0\\u202F]", "").replace(',', '.'));
            } catch (NumberFormatException e) {
                errors.add("rad %d: \"%s\" är inget antal säckar".formatted(lineNo, amount));
                continue;
            }
            if (sacks.signum() == 0) {
                continue; // a spreadsheet may write 0 on days nothing was used; the app has no entry then
            }

            BigDecimal kg = sacks.multiply(SACK_KG);
            if (kg.signum() < 0 || kg.stripTrailingZeros().scale() > 0) {
                errors.add("rad %d: %s säckar blir %s kg, appen sparar bara hela kg över 0"
                        .formatted(lineNo, amount, kg.stripTrailingZeros().toPlainString().replace('.', ',')));
                continue;
            }
            if (kgByDate.containsKey(day)) {
                errors.add("rad %d: %s finns redan längre upp i filen".formatted(lineNo, day));
                continue;
            }
            if (day.isAfter(today)) {
                errors.add("rad %d: %s ligger i framtiden".formatted(lineNo, day));
                continue;
            }
            try {
                kgByDate.put(day, kg.intValueExact());
            } catch (ArithmeticException e) {
                errors.add("rad %d: %s säckar är för mycket".formatted(lineNo, amount));
            }
        }
        return new Result(Collections.unmodifiableSortedMap(kgByDate), List.copyOf(errors));
    }

    /** The character right after the date on the first line that starts with one; ';' if there is none */
    private static char findSeparator(String[] lines) {
        for (String line : lines) {
            var matcher = DATE_THEN_SEPARATOR.matcher(line.strip());
            if (matcher.find()) {
                return matcher.group(1).charAt(0);
            }
        }
        return ';';
    }

    /** Splits one line, allowing cells in double quotes (with "" for a quote inside); cells are trimmed */
    static List<String> split(String line, char separator) {
        List<String> cells = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (quoted) {
                if (c == '"' && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    cell.append('"');
                    i++;
                } else if (c == '"') {
                    quoted = false;
                } else {
                    cell.append(c);
                }
            } else if (c == '"') {
                quoted = true;
            } else if (c == separator) {
                cells.add(cell.toString().strip());
                cell.setLength(0);
            } else {
                cell.append(c);
            }
        }
        cells.add(cell.toString().strip());
        return cells;
    }
}
