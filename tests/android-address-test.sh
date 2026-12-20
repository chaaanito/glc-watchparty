#!/bin/sh
# Pure Java validation tests; no Android SDK needed.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/AddressTest.java" <<'JAVA'
package com.glc.watchparty;
class AddressTest {
    static void good(String value,String expected) throws Exception {
        if(!ServerAddress.normalize(value).equals(expected)) throw new AssertionError(value);
    }
    static void bad(String value) throws Exception {
        try { ServerAddress.normalize(value); } catch(Exception e){return;}
        throw new AssertionError("Unexpectedly accepted: "+value);
    }
    public static void main(String[] args) throws Exception {
        good("watch.example.com", "https://watch.example.com");
        good(" https://watch.example.com/ ","https://watch.example.com");
        good("http://192.168.1.10:3000/","http://192.168.1.10:3000");
        good("http://10.0.0.2","http://10.0.0.2");
        good("http://172.31.0.2","http://172.31.0.2");
        good("HTTPS://watch.example.com:8443","https://watch.example.com:8443");
        for(String s:new String[]{"", "http://172.168.15.153:3000", "http://127.0.0.1", "http://example.com", "http://192.168.001.1", "http://192.168.1.256", "ftp://example.com", "https://u:p@example.com", "https://example.com/path", "https://example.com?q=1", "https://example.com/#fragment", "https://example.com:65536", "https://example.com:0"}) bad(s);
        System.out.println("PASS Android server address validation (19 cases)");
    }
}
JAVA
javac -d "$tmp" android/app/src/main/java/com/glc/watchparty/ServerAddress.java "$tmp/AddressTest.java"
java -cp "$tmp" com.glc.watchparty.AddressTest
