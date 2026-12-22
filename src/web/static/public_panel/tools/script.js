$(document).ready(() => {
    $.get("/api/rank", (data) => {
        if (!["superadmin", "admin", "coadmin"].includes(data.rank)) {
            if (data.rank != "guest") {
                $("#restrictedAdmin, #restrictedCoadmin, #restrictedSuperadmin").hide();
            } else location.href = "/";
        } else if (data.rank == "admin") {
            $("#restrictedSuperadmin").hide();
        } else if (data.rank == "coadmin") {
            $("#restrictedAdmin").hide();
            $("#restrictedSuperadmin").hide();
        } 

        $("h1").css("color", data.color)
    });

    $("#serverFetch").submit(() => {
        var guild_id = $("#serverFetch>input").val();;

        $.get(`/api/guilds/${guild_id}`, (data) => {
            if (data.status == 200) {
                Swal.fire({
                    title: "Success",
                    html: `Name: ${data.guild.name}<br>Owner: ${data.guild.owner}<br><img src="${data.guild.icon}"><br>Members: ${data.guild.memberCount}<br>Created: ${data.guild.created.toString()}`,
                    icon: "success",
                    heightAuto: false
                });
            } else {
                Swal.fire({
                    title: "Error!",
                    text: data.error,
                    icon: "error",
                    heightAuto: false
                });
            }
        });

        return false;
    });

    $("#userFetch").submit(() => {
        var user_id = $("#userFetch>input").val();;

        $.get(`/api/users/${user_id}`, (data) => {
            if (data.status == 200) {
                Swal.fire({
                    title: "Success",
                    html: `Name: ${data.user.tag}<br><img src="${data.user.avatar}"><br>Created: ${data.user.created.toString()}`,
                    icon: "success",
                    heightAuto: false
                });
            } else {
                Swal.fire({
                    title: "Error!",
                    text: data.error,
                    icon: "error",
                    heightAuto: false
                });
            }
        });

        return false;
    });

    $("#shutdown").click(() => {
        Swal.fire({
            title: 'Warning: Shutdown!',
            html: 'Are you sure you want to continue?<br><b>The following action cannot be undone!</b>',
            icon: 'error',
            confirmButtonText: 'Shutdown',
            showCancelButton: true,
            focusCancel: true,
            confirmButtonColor: "#c90000",
            reverseButtons: true,
            heightAuto: false
        }).then((button) => {
            if (button.isConfirmed) {
                $.post("/api/shutdown", (data) => {
                    Swal.fire({
                        title: "Shutdown issued!",
                        text: "The shutdown has been issued",
                        icon: "success",
                        heightAuto: false
                    })
                })
            } else {
                Swal.fire({
                    title: "Shutdown aborted!",
                    text: "The shutdown has been aborted",
                    icon: "info",
                    heightAuto: false
                })
            }
        })
    });

    $("#restart").click(() => {
        Swal.fire({
            title: 'Warning: Restart!',
            html: 'Are you sure you want to continue?<br><b>The following action cannot be undone!</b>',
            icon: 'error',
            confirmButtonText: '<span style="color:black">Restart</span>',
            showCancelButton: true,
            focusCancel: true,
            confirmButtonColor: "gold",
            reverseButtons: true,
            heightAuto: false
        }).then((button) => {
            if (button.isConfirmed) {
                $.post("/api/restart", (data) => {
                    Swal.fire({
                        title: "Restart issued!",
                        text: "The bot has been restarted!",
                        icon: "success",
                        heightAuto: false
                    });
                })
            } else {
                Swal.fire({
                    title: "Restart aborted!",
                    text: "The restart has been aborted",
                    icon: "info",
                    heightAuto: false
                })
            }
        })
    });

    $("#reload").click(() => {
        $.post("/api/reload", (data) => {
            Swal.fire({
                title: "Reload succeeded!",
                text: "All commands have successfully been reloaded!",
                icon: "success",
                heightAuto: false
            })
        })
    });

    $("#delSessions").click(() => {
        Swal.fire({
            title: 'Warning: Delete all sessions!',
            html: 'Are you sure you want to continue?<br><b>The following action cannot be undone!</b>',
            icon: 'error',
            confirmButtonText: 'Delete all sessions',
            showCancelButton: true,
            focusCancel: true,
            confirmButtonColor: "red",
            reverseButtons: true,
            heightAuto: false
        }).then((button) => {
            if (button.isConfirmed) {
                $.ajax({
                    url: "/api/sessions",
                    type: "DELETE",
                    success: (data) => {
                        if (data.status == 200) {
                            Swal.fire({
                                title: "All sessions deleted!",
                                html: `${data.count} sessions were deleted!<br>You will also have to login again!`,
                                icon: "success",
                                heightAuto: false
                            });
                        } else {
                            Swal.fire({
                                title: "Error!",
                                icon: "error",
                                heightAuto: false
                            });
                        }
                    }
                })
            }
        })
    })
});

var apiRestart = (type) => {
    $.ajax({
        url: `/api/restart/${type}`,
        type: "POST",
        success: (data) => {
            if (data.status == 200) {
                Swal.fire({
                    title: "API restart succeed!",
                    text: data.msg,
                    icon: "success",
                    heightAuto: false
                });
            } else {
                Swal.fire({
                    title: "Error!",
                    icon: "error",
                    text: data.error,
                    heightAuto: false
                });
            }
        }
    })
}