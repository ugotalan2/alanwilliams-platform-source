package com.alanwilliams.platform.apps;

import static org.junit.jupiter.api.Assertions.*;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class ReorderAppsRequestTest {

  @Test
  void constructorCreatesDefensiveCopy() {
    List<AppKey> original = new ArrayList<>(List.of(AppKey.PLATFORM));

    ReorderAppsRequest request = new ReorderAppsRequest(original);

    original.clear();

    assertEquals(List.of(AppKey.PLATFORM), request.appKeys());
  }

  @Test
  void accessorReturnsUnmodifiableList() {
    ReorderAppsRequest request = new ReorderAppsRequest(List.of(AppKey.PLATFORM));

    assertThrows(UnsupportedOperationException.class, () -> request.appKeys().clear());
  }

  @Test
  void preservesNullList() {
    ReorderAppsRequest request = new ReorderAppsRequest(null);

    assertNull(request.appKeys());
  }

  @Test
  void preservesDuplicateEntries() {
    List<AppKey> appKeys = List.of(AppKey.PLATFORM, AppKey.PLATFORM);

    ReorderAppsRequest request = new ReorderAppsRequest(appKeys);

    assertEquals(appKeys, request.appKeys());
  }

  @Test
  void preservesNullElements() {
    List<AppKey> appKeys = Arrays.asList(AppKey.PLATFORM, null);

    ReorderAppsRequest request = new ReorderAppsRequest(appKeys);

    assertEquals(appKeys, request.appKeys());
  }

  @Test
  void preservesEmptyList() {
    ReorderAppsRequest request = new ReorderAppsRequest(List.of());

    assertTrue(request.appKeys().isEmpty());
  }
}
