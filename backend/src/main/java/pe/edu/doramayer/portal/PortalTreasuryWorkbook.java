package pe.edu.doramayer.portal;

import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.xssf.usermodel.XSSFCell;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.Base64;
import java.util.zip.ZipInputStream;

final class PortalTreasuryWorkbook {
    private static final int INPUT_LIMIT = 120_000;
    private static final int UNCOMPRESSED_LIMIT = 2_000_000;

    private PortalTreasuryWorkbook() {}

    static String csv(String encoded) {
        try {
            var data = Base64.getDecoder().decode(encoded);
            if (data.length > INPUT_LIMIT || data.length == 0) throw invalid();
            verifyZipSize(data);
            try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(data))) {
                if (workbook.getNumberOfSheets() != 1) throw invalid();
                var sheet = workbook.getSheetAt(0);
                if (sheet.getLastRowNum() > 1_000) throw invalid();
                var first = sheet.getRow(0);
                int width = first != null && first.getLastCellNum() > 4 ? 6 : 4;
                var csv = new StringBuilder();
                for (int rowNumber = 0; rowNumber <= sheet.getLastRowNum(); rowNumber++) {
                    var row = sheet.getRow(rowNumber);
                    if (row != null) {
                        if (row.getLastCellNum() > width) throw invalid();
                        var cells = new String[width];
                        boolean empty = true;
                        for (int column = 0; column < cells.length; column++) {
                            cells[column] = value(row.getCell(column), rowNumber, column);
                            empty &= cells[column].isBlank();
                        }
                        if (!empty) csv.append(String.join(",", cells));
                    }
                    csv.append('\n');
                    if (csv.length() > INPUT_LIMIT) throw invalid();
                }
                return csv.toString();
            }
        } catch (IOException | IllegalArgumentException | org.apache.poi.ooxml.POIXMLException ex) {
            throw invalid();
        }
    }

    private static String value(XSSFCell cell, int row, int column) {
        if (cell == null || cell.getCellType() == CellType.BLANK) return "";
        if (cell.getCellType() == CellType.STRING) {
            var value = cell.getStringCellValue();
            if (value.length() > 50 || value.matches("(?s).*[\\r\\n,].*")) throw invalid();
            return value;
        }
        if (row > 0 && column == 3 && cell.getCellType() == CellType.NUMERIC) {
            // Bound the numeric scale before expanding the raw Excel representation.
            var value = new BigDecimal(cell.getRawValue()).stripTrailingZeros();
            if (value.scale() > 2 || value.scale() < -9 || value.precision() > 12) throw invalid();
            return value.toPlainString();
        }
        throw new PortalError(HttpStatus.BAD_REQUEST,
                "Fila " + (row + 1) + ". Usa códigos y periodo como texto. El saldo admite un número sin fórmula.");
    }

    private static void verifyZipSize(byte[] data) throws IOException {
        var buffer = new byte[8_192];
        int entries = 0;
        int total = 0;
        try (var zip = new ZipInputStream(new ByteArrayInputStream(data))) {
            while (zip.getNextEntry() != null) {
                if (++entries > 64) throw invalid();
                int count;
                while ((count = zip.read(buffer)) != -1) {
                    total += count;
                    if (total > UNCOMPRESSED_LIMIT) throw invalid();
                }
            }
        }
        if (entries == 0) throw invalid();
    }

    private static PortalError invalid() {
        return new PortalError(HttpStatus.BAD_REQUEST,
                "El XLSX debe contener una hoja con cuatro columnas (o seis con concepto y vencimiento) y hasta 1.000 filas de saldos.");
    }
}
