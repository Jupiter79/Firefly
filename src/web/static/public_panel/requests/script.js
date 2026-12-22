$(document).ready(() => {
    $.get("/api/web/requests", (results) => {
        var no = 0;
        try {
            results.requests.forEach(x => {
                no++;

                $("#table").append(`<tr>
            <th>${no}</th>
            <td>${x.ip}</td><td>${x.requests}</td>
            <td><a href="./exact/?ip=${x.ip}" target="_blank" class="btn btn-success exact">Show exact requests</a></a>
            <td><a href="./ipinfo/?ip=${x.ip}" target="_blank" class="btn btn-warning">IP info</button></a>
            <td><button disabled class="btn btn-secondary">Block IP</button></button>
            </tr>`)
            })
        } catch(e) {}

        $.get("/api/rank", (data) => {
            $("*:not(button, a)").css("color", data.color);

            if (!["superadmin", "admin"].includes(data.rank)) location.href = "/";

            if (data.rank != "superadmin") {
                $(".exact").css("display", "none")
            }
        })
    });

    $("#rawIp").on("change paste keyup", function () {
        $("#lookup").prop("disabled", !/^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test($("#rawIp").val()));
    })

    $("#lookup").click(() => {
        var ip = $("#rawIp").val();

        window.open(`./ipinfo/?ip=${ip}`, '_blank');
    })

    $("#rawIp").keypress(function (e) {
        if (e.which == 13) {
            if (!$("#lookup").attr("disabled")) $("#lookup").click();

            return false;
        }
    });
});