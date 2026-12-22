$(document).ready(() => {
    $.get("/api/guilds", (results) => {

        results.forEach(x => {
            var admin = "Unknown";
            if (x.adminPerm != null) admin = x.adminPerm ? "✔️" : "❌";

            var ageDays = (Date.now() - x.created_at) / 1000 / 60 / 60 / 24;

            $("#table").append(`<tr><th><img alt="Not found" src="${x.icon}"></th><td>${x.name}</td><td>${x.owner}</td><td>${admin}</td><td>${x.premium ? "✔️" : "❌"}</td><td>${x.memberCount}</td><td>${Math.round(ageDays)} days</td><td>${x.prefix}</td><td><button onclick="join('${x.id}')" class="btn btn-success">Join</button></td>/tr>`)
        });

        $.get("/api/rank", (data) => {
            if (!["superadmin", "admin", "coadmin"].includes(data.rank)) {
                $(".btn-success").hide();
            }

            $("*:not(button)").css("color", data.color);
        });
    })
});

var join = (id) => {
    if (id) {
        $.get(`/api/guilds/${id}/invite`, result => {
            if (result.status == 200) {
                var win = window.open(result.invite, '_blank');
                win.focus();
            } else {
                Swal.fire({
                    title: "Error!",
                    text: result.error,
                    icon: "error",
                    heightAuto: false
                });
            }
        })
    } else {
        Swal.fire({
            title: "Error!",
            text: "No id was specified",
            icon: "error",
            heightAuto: false
        });
    }
}