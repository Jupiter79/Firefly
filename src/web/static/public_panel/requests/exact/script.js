const urlSearchParams = new URLSearchParams(window.location.search);
const params = Object.fromEntries(urlSearchParams.entries());

$(document).ready(() => {
    if (!params.ip) return document.body.innerHTML = `<span style="color:white">Error no ip entered!</span>`

    $.get(`/api/web/requests/${params.ip}`, (result) => {
        if (result.status != 200) return document.body.innerHTML = `<span style="color:white">${result.error}</span>`;

        document.title = `Exact Requests (${params.ip})`;

        $("#title").html(`All requests in the last 7 days for IP: <span style="color:white"><b>${params.ip}</b></span>`);

        var no = 0;
        result.visits.forEach(x => {
            no++;

            $("#table").append(`<tr>
            <th>${no}</th>
            <td>${x.url}</td>
            <td>${x.times_visited}</td>
            </tr>`)
        })

        $.get("/api/rank", (data) => {
            $("*:not(button):not(h1 *)").css("color", data.color);

            if (!["superadmin", "admin"].includes(data.rank)) location.href = "/";
        })
    });
});