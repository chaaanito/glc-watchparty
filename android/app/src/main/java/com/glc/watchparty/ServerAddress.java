package com.glc.watchparty;

import java.net.URI;

/** Validate a server origin before any connection or WebView navigation. */
final class ServerAddress {
    static String normalize(String input) throws Exception {
        String raw = input.trim();
        if (raw.isEmpty()) throw new Exception("Enter your server address");
        if (!raw.contains("://")) raw = "https://" + raw;
        URI u = new URI(raw);
        if (u.getHost() == null || u.getUserInfo() != null || u.getQuery() != null
                || u.getFragment() != null || !(u.getPath().isEmpty() || u.getPath().equals("/"))
                || u.getPort() > 65535 || u.getPort() == 0)
            throw new Exception("Enter a server address without a path, credentials or query");
        String proto = u.getScheme();
        if (!"https".equalsIgnoreCase(proto) && !"http".equalsIgnoreCase(proto))
            throw new Exception("Use HTTP or HTTPS");
        if ("http".equalsIgnoreCase(proto) && !privateIPv4(u.getHost()))
            throw new Exception("HTTP requires a private IPv4 address");
        return proto.toLowerCase(java.util.Locale.ROOT) + "://" + u.getRawAuthority();
    }

    private static boolean privateIPv4(String h) {
        try {
            String[] p = h.split("\\.");
            if (p.length != 4) return false;
            int[] a = new int[4];
            for (int i = 0; i < 4; i++) {
                if (!p[i].matches("0|[1-9][0-9]{0,2}")) return false;
                a[i] = Integer.parseInt(p[i]);
                if (a[i] > 255) return false;
            }
            return a[0] == 10 || a[0] == 192 && a[1] == 168
                    || a[0] == 172 && a[1] >= 16 && a[1] <= 31;
        } catch (Exception e) { return false; }
    }
}
