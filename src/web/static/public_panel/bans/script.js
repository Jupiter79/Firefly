$(document).ready(() => {
    var audio = new Audio('allah3.mp3');

    $.get("/api/bans", (results) => {

        $.get("/api/rank", (data) => {
            if (!["superadmin", "admin", "coadmin", "mod"].includes(data.rank)) {
                $("#ban").hide();
                $(".unban").parent().hide()
            } else if (!["superadmin", "admin", "coadmin"].includes(data.rank)) {
                $("#banPermanent").hide();
            }

            $("*:not(button)").css("color", data.color);

            $(".unban").addClass(data.rank == "superadmin" ? "btn-warning" : "btn-secondary");

            var no = 0;
            results.forEach(x => {
                no++;

                var time = new Date(x.time);
                time = `${time.getHours()}:${time.getMinutes()}:${time.getSeconds()} / ${time.getDate()}.${time.getMonth() + 1}.${time.getFullYear()}`;

                $("#table").append(`<tr><th>${no}</th><td>${x.user_id}</td><td>${x.moderator_id}</td><td>${time}</td><td>${x.permanent ? "✅" : "❌"}</td><td>${x.reason}</td><td><button ${!x.permanent || data.rank == "superadmin" ? "" : "disabled"} onclick="unban('${x.user_id}', ${x.permanent})" class="unban btn ${!x.permanent || data.rank == "superadmin" ? (x.permanent ? "btn-danger" : "btn-warning") : "btn-secondary"}">Unban</button></td></tr>`)
            });
        });
    })

    $(".form-group").submit((e) => {
        var user_id = $("#userid").val();
        var reason = $("#reason").val();

        var permanent_ = $(e.originalEvent.submitter).attr("id");
        var permanent = permanent_ == "banPermanent";

        if (!isNaN(user_id)) {
            $.get(`/api/users/${user_id}`, (data) => {
                if (data.status == 200) {
                    Swal.fire({
                        title: !permanent ? 'Ban Confirm' : "PERMANENT Ban Confirm",
                        html: !permanent ? `Are you sure you want to ban the following user-id:<br><b>${user_id} (${data.user.tag})</b>` : `Are you sure you want to <b><u>PERMANENTLY</u></b> ban the following user-id:<br><b>${user_id} (${data.user.tag})</b><br>Only a superadmin will be able to unban the user again!<br><br><img src="./osama.jpg" style="width=7%">`,
                        icon: 'error',
                        confirmButtonText: !permanent ? "Ban" : "Ban PERMANENTLY",
                        showCancelButton: true,
                        focusCancel: true,
                        confirmButtonColor: !permanent ? "#c90000" : "black",
                        reverseButtons: true,
                        heightAuto: false
                    }).then((button) => {
                        if (button.isConfirmed) {
                            $.ajax("/api/bans", {
                                type: "PUT",
                                contentType: "application/json",
                                data: JSON.stringify({
                                    user_id: user_id,
                                    reason: reason,
                                    permanent: permanent
                                }),
                                success: (data) => {
                                    if (data.status == 200) {
                                        window.location.reload();
                                    } else {
                                        Swal.fire({
                                            title: "Error!",
                                            html: data.error + `<br><br><video width="100%" autoplay><source src="./error.mp4" type="video/mp4"></video>`,
                                            icon: "error",
                                            heightAuto: false
                                        })

                                        audio.pause();
                                        audio.currentTime = 0;
                                    }
                                }
                            })
                        } else {
                            audio.pause();
                            audio.currentTime = 0;
                        }
                    });

                    if (permanent) {
                        audio.volume = 0.3;

                        audio.play();
                    }
                } else {
                    Swal.fire({
                        title: "Error!",
                        text: data.error,
                        icon: "error",
                        heightAuto: false
                    })
                }
            });
        } else {
            Swal.fire({
                title: "Error!",
                text: "The user-id must be a number!",
                icon: "error",
                heightAuto: false
            })
        }
    });
})

var unban = (user_id, permanent) => {
    $.get(`/api/users/${user_id}`, (data) => {
        if (data.status == 200) {
            Swal.fire({
                title: 'Unban Confirm',
                html: !permanent ? `Are you sure you want to unban the following user-id:<br><b>${user_id} (${data.user.tag})</b>` : `Are you sure you want to remove the <b><span style="color:red">permanent</span></b> ban for the user-id:<br><b>${user_id} (${data.user.tag})</b>`,
                icon: 'warning',
                confirmButtonText: 'Unban',
                showCancelButton: true,
                focusCancel: true,
                confirmButtonColor: "#07d100",
                reverseButtons: true,
                heightAuto: false
            }).then((button) => {
                if (button.isConfirmed) {
                    $.ajax(`/api/bans/${user_id}`, {
                        type: "DELETE",
                        success: (data) => {
                            if (data.status == 200) {
                                window.location.reload();
                            } else {
                                Swal.fire({
                                    title: "Error!",
                                    text: data.error,
                                    icon: "error",
                                    heightAuto: false
                                });
                            }
                        }
                    })
                }
            })
        }
    });
}