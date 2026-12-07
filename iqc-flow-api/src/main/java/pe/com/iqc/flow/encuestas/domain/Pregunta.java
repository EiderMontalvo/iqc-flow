package pe.com.iqc.flow.encuestas.domain;

/**
 *lo que se califica de 1 (muy insatisfecho) a 5 (muy satisfecho). El portal, el panel y el Excel toman de aquí los textos. Si cambia el
 *sentido de una pregunta, sube {@link #VERSION}: cada respuesta guarda con qué versión se respondió
 */
public enum Pregunta {
  ATENCION("Atención de IQC", "Amabilidad, claridad y rapidez al responder sus consultas", false),
  PLANIFICACION("Planificación del servicio", "Coordinación de fechas, plan de trabajo e información previa", false),
  EQUIPO_AUDITOR("Equipo auditor", "Conocimiento, trato e imparcialidad", false),
  INFORME("Informe de auditoría", "Claridad y utilidad de los resultados", false),
  PLAZOS("Cumplimiento de plazos", "Entrega del informe, del certificado y de otros documentos", false),
  SATISFACCION("Satisfacción general", "Su experiencia con IQC en conjunto", true);

  public static final int VERSION = 1;
  public static final String RECOMENDACION = "¿Qué tan probable es que recomiende IQC a otra empresa?";
  public static final String COMENTARIO = "¿Qué hicimos bien y qué podemos mejorar?";

  private final String titulo;
  private final String ayuda;
  private final boolean obligatoria;

  Pregunta(String titulo, String ayuda, boolean obligatoria) {
    this.titulo = titulo;
    this.ayuda = ayuda;
    this.obligatoria = obligatoria;
  }

  public String titulo() { return titulo; }
  public String ayuda() { return ayuda; }
  /**las demás admiten «no aplica»*/
  public boolean obligatoria() { return obligatoria; }
  public String columna() { return name().toLowerCase(java.util.Locale.ROOT); }
}
