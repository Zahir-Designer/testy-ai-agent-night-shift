# Tirion task 6: make the localhost redirect safe

SonarQube reports an open redirect at console/guard.mjs line 26, because the redirect address is built from the request. Fix the cause: screens live after `#`, which never reaches the server, so the page redirect needs no part of the request. Redirect only a GET for `/` or `/index.html` to a fixed address made from the loopback host and the port this server listens on, always ending in `/`. Refuse everything else sent to localhost as before. Start with a failing test that sends paths such as `//example.com`, `/\example.com` and an encoded version, and a Host with a different port.

Never read, list or write any `.env*` file. Edit only console/. One shell command at a time, each under 60 seconds. Port 4180 is in use: leave it alone. No commits. Finish with what passed and what failed.
