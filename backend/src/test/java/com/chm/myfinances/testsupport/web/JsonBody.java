package com.chm.myfinances.testsupport.web;

import com.fasterxml.jackson.core.JsonProcessingException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * A request body built from a valid base that each test overrides field by field, so an edit or
 * rejection case states only the field it is about. Unlike {@code Map.of}, it keeps a {@code null}
 * value, which serializes as an explicit JSON {@code null}.
 */
public final class JsonBody {

  private final Map<String, Object> fields = new LinkedHashMap<>();

  private JsonBody() {}

  /** Alternating keys and values. */
  public static JsonBody of(Object... keysAndValues) {
    if (keysAndValues.length % 2 != 0) {
      throw new IllegalArgumentException("expected key/value pairs");
    }
    JsonBody body = new JsonBody();
    for (int i = 0; i < keysAndValues.length; i += 2) {
      body.fields.put((String) keysAndValues[i], keysAndValues[i + 1]);
    }
    return body;
  }

  public JsonBody with(String key, Object value) {
    fields.put(key, value);
    return this;
  }

  public JsonBody withAll(Map<String, ?> more) {
    fields.putAll(more);
    return this;
  }

  public JsonBody without(String key) {
    fields.remove(key);
    return this;
  }

  public String json() throws JsonProcessingException {
    return JsonSupport.toJson(fields);
  }
}
