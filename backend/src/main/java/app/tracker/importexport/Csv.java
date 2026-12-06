package app.tracker.importexport;

import java.util.ArrayList;
import java.util.List;

/** Small RFC 4180 reader/writer: quoted fields, "" escapes, commas and new lines inside quotes, BOM. */
final class Csv {

    private Csv() {}

    /** One parsed record plus the line it started on (for error messages). */
    record Line(int number, List<String> fields) {}

    static List<Line> parse(String text) {
        List<Line> lines = new ArrayList<>();
        List<String> fields = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean quoted = false;
        int lineNo = 1;
        int startLine = 1;
        int i = text.startsWith("﻿") ? 1 : 0;

        for (; i < text.length(); i++) {
            char c = text.charAt(i);
            if (quoted) {
                if (c == '"') {
                    if (i + 1 < text.length() && text.charAt(i + 1) == '"') {
                        field.append('"');
                        i++;
                    } else {
                        quoted = false;
                    }
                } else {
                    if (c == '\n') lineNo++;
                    field.append(c);
                }
            } else if (c == '"') {
                quoted = true;
            } else if (c == ',') {
                fields.add(field.toString());
                field.setLength(0);
            } else if (c == '\r' || c == '\n') {
                if (c == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') i++;
                fields.add(field.toString());
                field.setLength(0);
                addIfNotBlank(lines, startLine, fields);
                fields = new ArrayList<>();
                lineNo++;
                startLine = lineNo;
            } else {
                field.append(c);
            }
        }
        if (field.length() > 0 || !fields.isEmpty()) {
            fields.add(field.toString());
            addIfNotBlank(lines, startLine, fields);
        }
        return lines;
    }

    private static void addIfNotBlank(List<Line> lines, int number, List<String> fields) {
        boolean blank = fields.stream().allMatch(String::isBlank);
        if (!blank) lines.add(new Line(number, fields));
    }

    /** Quotes a value the way Tappy does for text columns. */
    static String quote(String value) {
        return "\"" + (value == null ? "" : value.replace("\"", "\"\"")) + "\"";
    }
}
