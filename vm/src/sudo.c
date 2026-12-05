/* sudo minimal pour le labo : autorise les membres du groupe « sudo » à lancer une commande en root. */
#include <grp.h>
#include <pwd.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static int in_sudo_group(uid_t uid) {
  struct passwd *pw = getpwuid(uid);
  struct group *gr = getgrnam("sudo");
  if (!pw || !gr) return 0;
  if (pw->pw_gid == gr->gr_gid) return 1;
  for (char **m = gr->gr_mem; *m; m++)
    if (strcmp(*m, pw->pw_name) == 0) return 1;
  return 0;
}

int main(int argc, char **argv) {
  uid_t uid = getuid();
  if (uid != 0 && !in_sudo_group(uid)) {
    struct passwd *pw = getpwuid(uid);
    fprintf(stderr, "%s n'est pas dans le fichier sudoers (groupe sudo). Cet incident sera signalé.\n",
            pw ? pw->pw_name : "?");
    return 1;
  }
  if (argc < 2) {
    fprintf(stderr, "usage : sudo commande [arguments...]\n");
    return 1;
  }
  if (setgid(0) || setuid(0)) { perror("sudo"); return 1; }
  setenv("HOME", "/root", 1);
  setenv("USER", "root", 1);
  setenv("LOGNAME", "root", 1);
  execvp(argv[1], argv + 1);
  fprintf(stderr, "sudo: %s : commande introuvable\n", argv[1]);
  return 127;
}
