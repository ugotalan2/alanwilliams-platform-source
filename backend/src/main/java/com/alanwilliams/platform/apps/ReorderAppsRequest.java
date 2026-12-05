package com.alanwilliams.platform.apps;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public record ReorderAppsRequest(List<AppKey> appKeys) {

  public ReorderAppsRequest {
    if (appKeys != null) {
      appKeys = Collections.unmodifiableList(new ArrayList<>(appKeys));
    }
  }
}
