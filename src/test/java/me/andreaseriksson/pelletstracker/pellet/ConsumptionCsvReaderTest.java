package me.andreaseriksson.pelletstracker.pellet;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ConsumptionCsvReaderTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 1, 10);

    private static ConsumptionCsvReader.Result read(String csv) {
        return ConsumptionCsvReader.read(csv, TODAY);
    }

    @Test
    void readsTheExportBack() {
        var entries = List.of(
                new PelletEntry(LocalDate.of(2026, 1, 1), 240),
                new PelletEntry(LocalDate.of(2026, 1, 3), 8),
                new PelletEntry(LocalDate.of(2026, 1, 4), 1),
                new PelletEntry(LocalDate.of(2026, 1, 7), 20));

        var result = read(ConsumptionCsvWriter.write(entries, TODAY));

        assertEquals(List.of(), result.errors());
        assertEquals(Map.of(
                LocalDate.of(2026, 1, 1), 240,
                LocalDate.of(2026, 1, 3), 8,
                LocalDate.of(2026, 1, 4), 1,
                LocalDate.of(2026, 1, 7), 20), result.kgByDate());
    }

    @Test
    void readsANumbersSheetWithExtraColumnsBomAndHeader() {
        var result = read("\uFEFFDatum;Säckar;;;\r\n2021-09-02;15;;;\r\n2021-09-03;;;;\r\n2021-09-04;0;;;\r\n");

        assertEquals(List.of(), result.errors());
        assertEquals(Map.of(LocalDate.of(2021, 9, 2), 240), result.kgByDate());
    }

    @Test
    void readsCommaSeparatedWithQuotedDecimalComma() {
        var result = read("Date,Sacks\n2026-01-01,\"0,5\"\n2026-01-02,1.25\n");

        assertEquals(List.of(), result.errors());
        assertEquals(Map.of(LocalDate.of(2026, 1, 1), 8, LocalDate.of(2026, 1, 2), 20), result.kgByDate());
    }

    @Test
    void readsTabSeparatedWithSpacesInTheNumber() {
        var result = read("2026-01-01\t1 000\n2026-01-02\t 2 \n");

        assertEquals(List.of(), result.errors());
        assertEquals(16_000, result.kgByDate().get(LocalDate.of(2026, 1, 1)));
        assertEquals(32, result.kgByDate().get(LocalDate.of(2026, 1, 2)));
    }

    @Test
    void reportsEveryProblemWithItsLineNumber() {
        var result = read("""
                2026-01-01;1
                2026-02-30;1
                2026-01-02;mycket
                2026-01-03;1,3
                2026-01-01;2
                2026-01-11;1
                2026-01-04;-1
                """);

        assertEquals(List.of(
                "rad 2: 2026-02-30 är inget giltigt datum",
                "rad 3: \"mycket\" är inget antal säckar",
                "rad 4: 1,3 säckar blir 20,8 kg, appen sparar bara hela kg över 0",
                "rad 5: 2026-01-01 finns redan längre upp i filen",
                "rad 6: 2026-01-11 ligger i framtiden",
                "rad 7: -1 säckar blir -16 kg, appen sparar bara hela kg över 0"), result.errors());
    }

    @Test
    void textWithoutDates_givesNothing() {
        var result = read("hej\ndå\n");

        assertTrue(result.kgByDate().isEmpty());
        assertTrue(result.errors().isEmpty());
    }

    @Test
    void split_handlesQuotesInsideQuotedCells() {
        assertEquals(List.of("a", "b \"c\"", ""), ConsumptionCsvReader.split("a;\"b \"\"c\"\"\";", ';'));
    }
}
