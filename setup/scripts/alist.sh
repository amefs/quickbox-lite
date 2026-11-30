#!/bin/bash
#
# [QuickBox Lite AList Installer (Main)]
#
# GitHub:           https://github.com/amefs/quickbox-lite
# Author:           Amefs
# Current version:  v1.6.1
#
# SPDX-License-Identifier: GPL-3.0-or-later
#
################################################################################

logpath=$1
bash /usr/local/bin/quickbox/package/install/installpackage-alist -l "$logpath"
