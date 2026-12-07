package pe.com.iqc.flow.encuestas.application;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Encuesta;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Grupo;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.PromedioPregunta;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Respuesta;
import pe.com.iqc.flow.encuestas.application.DtosEncuestas.Resultados;
import pe.com.iqc.flow.encuestas.domain.Pregunta;

/**el libro para la auditoría: una hoja con los resultados y otra con cada encuesta, respondida o no*/
final class ExcelEncuestas {
  private static final DateTimeFormatter FECHA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

  private ExcelEncuestas() {
  }

  static byte[] escribir(String alcance, Resultados r, List<Encuesta> encuestas, Clock reloj) {
    try (XSSFWorkbook libro = new XSSFWorkbook(); ByteArrayOutputStream salida = new ByteArrayOutputStream()) {
      Font negrita = libro.createFont();
      negrita.setBold(true);
      CellStyle titulo = libro.createCellStyle();
      titulo.setFont(negrita);

      Sheet resumen = libro.createSheet("Resultados");
      int f = 0;
      fila(resumen, f++, titulo, "Satisfacción del cliente");
      fila(resumen, f++, null, alcance);
      fila(resumen, f++, null, "Generado el " + fecha(reloj.instant(), reloj) + " (hora de Lima)");
      f++;
      fila(resumen, f++, null, "Encuestas", r.encuestas());
      fila(resumen, f++, null, "Respondidas", r.respondidas());
      fila(resumen, f++, null, "Clientes satisfechos (4 o 5 de 5), %", r.satisfechos());
      fila(resumen, f++, null, "Recomendación neta (NPS, de -100 a 100)", r.recomendacionNeta());
      fila(resumen, f++, null, "Respuestas que requieren atención", r.requierenAtencion());
      f++;
      fila(resumen, f++, titulo, "Pregunta (de 1 a 5)", "Promedio", "Respuestas");
      for (PromedioPregunta p : r.preguntas()) fila(resumen, f++, null, p.titulo(), p.promedio(), p.respuestas());
      f++;
      fila(resumen, f++, titulo, "Por servicio", "Satisfechos, %", "Respuestas");
      for (Grupo g : r.porServicio()) fila(resumen, f++, null, g.nombre(), g.satisfechos(), g.respuestas());
      f++;
      fila(resumen, f++, titulo, "Por norma", "Satisfechos, %", "Respuestas");
      for (Grupo g : r.porNorma()) fila(resumen, f++, null, g.nombre(), g.satisfechos(), g.respuestas());
      anchos(resumen, 44, 16, 14);

      Sheet detalle = libro.createSheet("Encuestas");
      List<Object> cabecera = new ArrayList<>(List.of("Empresa", "Documento", "Servicio", "Año", "Normas", "Estado", "Enviada", "Respondida", "Respondió", "Cargo"));
      Arrays.stream(Pregunta.values()).forEach(p -> cabecera.add(p.titulo()));
      cabecera.addAll(List.of("Recomendación (0 a 10)", "Comentario"));
      fila(detalle, 0, titulo, cabecera.toArray());
      int n = 1;
      for (Encuesta e : encuestas) {
        Respuesta x = e.respuesta();
        List<Object> celdas = new ArrayList<>(Arrays.asList(e.cliente().nombre(), e.documentoCliente(), e.servicioNombre(), e.anio(), String.join(", ", e.normas()),
            e.estado().name().charAt(0) + e.estado().name().substring(1).toLowerCase(java.util.Locale.ROOT), fecha(e.enviadaEn(), reloj), x == null ? null : fecha(x.en(), reloj),
            x == null ? null : x.nombre(), x == null ? null : x.cargo()));
        for (Pregunta p : Pregunta.values()) celdas.add(x == null ? null : x.calificaciones().get(p));
        celdas.add(x == null ? null : x.recomendacion());
        celdas.add(x == null ? null : x.comentario());
        fila(detalle, n++, null, celdas.toArray());
      }
      anchos(detalle, 44, 16, 26, 8, 30, 13, 18, 18, 30, 26, 14, 14, 14, 14, 14, 14, 16, 80);
      detalle.createFreezePane(1, 1);
      libro.write(salida);
      return salida.toByteArray();
    } catch (IOException e) {
      throw new UncheckedIOException("No se pudo armar el Excel de encuestas", e);
    }
  }

  /**los textos van como texto: lo que escribe un cliente («=…») nunca se interpreta como fórmula*/
  private static void fila(Sheet hoja, int numero, CellStyle estilo, Object... valores) {
    Row fila = hoja.createRow(numero);
    for (int i = 0; i < valores.length; i++) {
      var celda = fila.createCell(i);
      if (valores[i] instanceof Number x) celda.setCellValue(x.doubleValue()); else if (valores[i] != null) celda.setCellValue(valores[i].toString());
      if (estilo != null) celda.setCellStyle(estilo);
    }
  }

  private static void anchos(Sheet hoja, int... anchos) { for (int i = 0; i < anchos.length; i++) hoja.setColumnWidth(i, anchos[i] * 256); }

  private static String fecha(Instant i, Clock reloj) { return i == null ? null : FECHA.format(i.atZone(reloj.getZone())); }
}
