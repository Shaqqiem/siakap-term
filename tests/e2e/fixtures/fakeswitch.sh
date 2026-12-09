#!/bin/bash
# Pretends to be a switch console on the other end of a serial line.
printf '\r\nUser Access Verification\r\n\r\n'
while true; do
  printf 'core-sw01# '
  IFS= read -r line || exit 0
  line=${line%$'\r'}
  case "$line" in
    "show version") printf 'Siakap Demo Switch Software, Version 15.2(7)E8\r\ncore-sw01 uptime is 4 weeks, 2 days, 3 hours\r\n';;
    "show ip interface brief")
      printf 'Interface              IP-Address      OK? Method Status                Protocol\r\n'
      printf 'Vlan1                  10.0.0.2        YES NVRAM  up                    up\r\n'
      printf 'GigabitEthernet1/0/1   unassigned      YES unset  up                    up\r\n'
      printf 'GigabitEthernet1/0/2   unassigned      YES unset  down                  down\r\n'
      printf 'GigabitEthernet1/0/24  unassigned      YES unset  up                    up\r\n';;
    "") ;;
    *) printf '%% Invalid input detected\r\n';;
  esac
done
