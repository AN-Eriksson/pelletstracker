package me.andreaseriksson.pelletstracker.exception;

import java.util.List;

/**
 * A CSV file that cannot be imported. Answers 400 with one detail per problem ("rad N: …").
 */
public class CsvImportException extends RuntimeException {

    private final List<String> problems;

    public CsvImportException(List<String> problems) {
        super("The CSV file cannot be imported");
        this.problems = List.copyOf(problems);
    }

    public List<String> getProblems() {
        return problems;
    }
}
